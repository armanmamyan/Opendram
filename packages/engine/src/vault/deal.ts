import {
  dealSchema,
  type Deal,
  type DealMovement,
  type DealSnapshot,
  type Transaction,
} from "../schema/index.ts";
import {
  packRateRequiredQuoteCcys,
  packReferenceQuoteCcy,
} from "../schema/pack.ts";
import { EngineError } from "../protocol/errors.ts";
import { calculateDeal, dealDefaultVatRateBps } from "../deal/calc.ts";
import { dealLedgerFields } from "../deal/ledger-fields.ts";
import { isStablecoin, lookupRate } from "./rates.ts";
import { assertRefSafe } from "./tx-economics.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

/**
 * Vault side of the deal block: reference rates from rates/, the shared
 * calculation, ledger-field mirroring, the posting checks that need the vault
 * (wallets, company accounts, pack reference rates) and the posting snapshot.
 */

type Raw = Record<string, unknown>;

/** Directions whose stablecoin rows need the day's reference rate. */
const RATE_REQUIRED_TYPES = new Set(["buy", "sell"]);

/**
 * Draft save / direct post / adjust: when the input carries a deal, recompute
 * it and overwrite the top-level ledger fields from it. Inputs without a deal
 * pass through untouched. The snapshot is only ever written on posting.
 */
export function applyDealToInput(vault: Vault, raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const tx = raw as Raw;
  if (tx.deal === undefined || tx.deal === null) return raw;
  if (typeof tx.deal !== "object" || Array.isArray(tx.deal))
    throw new EngineError("VALIDATION", { field: "deal" });
  // Computed parts are always recalculated; a client's copy is ignored.
  const { totals: _t, snapshot: _s, ...input } = tx.deal as Raw;
  let parsed: Deal;
  try {
    parsed = validate(dealSchema, input);
  } catch (err) {
    if (err instanceof EngineError)
      throw new EngineError(err.code, {
        field: err.field ? `deal.${err.field}` : "deal",
        detail: err.detail,
      });
    throw err;
  }
  const bookedAt = typeof tx.bookedAt === "string" ? tx.bookedAt : vault.now();
  const deal = computeDeal(vault, { ...parsed, snapshot: undefined }, bookedAt);
  return {
    ...tx,
    ...dealLedgerFields(deal, deal.totals!, {
      rateQuoteCcys: packRateRequiredQuoteCcys(vault.state.pack),
    }),
    deal,
  };
}

/** Reference rates + calculation. Returns the deal with computed fields filled. */
function computeDeal(vault: Vault, deal: Deal, bookedAt: string): Deal {
  const date = bookedAt.slice(0, 10);
  const packQuote = packReferenceQuoteCcy(vault.state.pack);
  const withRate = (m: DealMovement): DealMovement => {
    if (!m.asset.trim() || !isStablecoin(vault, m.asset)) return m;
    const { entry } = lookupRate(vault, date, m.asset);
    if (!entry) {
      // A recorded rate left over from another pack's currency does not count.
      const old = m.referenceRate;
      return old?.rateId && old.quote.toUpperCase() !== packQuote
        ? { ...m, referenceRate: undefined }
        : m;
    }
    return {
      ...m,
      referenceRate: {
        rate: entry.rate,
        quote: entry.quote,
        date: entry.date,
        rateId: entry.id,
      },
    };
  };
  const enriched: Deal = {
    ...deal,
    gives: deal.gives.map(withRate),
    receives: deal.receives.map(withRate),
  };
  const { deal: out } = calculateDeal(enriched, {
    defaultVatRateBps: dealDefaultVatRateBps(vault.state.pack),
  });
  return stripUndefined(out);
}

/**
 * Posting: recalculate, enforce every deal rule, fill wallet addresses, write
 * the snapshot and re-mirror the ledger fields. Returns the new candidate.
 */
export function finalizeDealForPosting<
  T extends Pick<Transaction, "bookedAt" | "kind" | "primarySubjectId"> & {
    deal?: Deal | null;
  },
>(vault: Vault, candidate: T): T {
  if (candidate.deal === null) {
    // A draft whose deal was removed posts like any plain ledger row.
    const { deal: _drop, ...rest } = candidate;
    return rest as T;
  }
  if (!candidate.deal) return candidate;
  if (candidate.kind === "internal")
    throw new EngineError("VALIDATION", {
      field: "kind",
      detail: "a customer deal cannot be internal",
    });
  const recomputed = computeDeal(
    vault,
    { ...candidate.deal, snapshot: undefined },
    candidate.bookedAt,
  );
  const { issues } = calculateDeal(recomputed, {
    defaultVatRateBps: dealDefaultVatRateBps(vault.state.pack),
  });
  const first = issues[0];
  if (first)
    throw new EngineError(first.code, {
      field: first.field,
      detail: first.detail,
    });

  const deal = checkAgainstVault(
    vault,
    recomputed,
    candidate.bookedAt.slice(0, 10),
  );
  const totals = deal.totals!;
  const final: Deal = {
    ...deal,
    snapshot: buildSnapshot(vault, candidate.primarySubjectId, deal),
  };
  return {
    ...candidate,
    ...dealLedgerFields(final, totals, {
      rateQuoteCcys: packRateRequiredQuoteCcys(vault.state.pack),
    }),
    deal: final,
  };
}

function checkAgainstVault(vault: Vault, deal: Deal, date: string): Deal {
  const s = vault.state;
  const accounts = s.config.org.companyAccounts ?? [];
  const checkCompanyAccount = (
    field: string,
    ref: string | null | undefined,
  ) => {
    if (accounts.length > 0 && !accounts.some((a) => a.id === ref))
      throw new EngineError("NOT_FOUND", {
        field,
        detail: `company account ${ref ?? ""}`,
      });
  };
  const fix = (key: "gives" | "receives") =>
    deal[key].map((m, i): DealMovement => {
      const at = `deal.${key}.${i}`;
      if (m.sourceWalletId && !s.wallets.has(m.sourceWalletId))
        throw new EngineError("NOT_FOUND", {
          field: `${at}.sourceWalletId`,
          detail: m.sourceWalletId,
        });
      if (
        RATE_REQUIRED_TYPES.has(deal.type) &&
        packRateRequiredQuoteCcys(vault.state.pack).includes(
          deal.valuationCcy.toUpperCase(),
        ) &&
        isStablecoin(vault, m.asset) &&
        !m.referenceRate?.rateId
      )
        throw new EngineError("RATE_MISSING", {
          field: `${at}.referenceRate`,
          detail: `${m.asset.toUpperCase()} ${date}`,
        });
      const d = m.destination!;
      if (d.kind === "company_account")
        checkCompanyAccount(`${at}.destination.accountRef`, d.accountRef);
      if (d.kind === "customer_account")
        assertRefSafe(`${at}.destination.accountRef`, d.accountRef);
      if (!d.walletId) return m;
      const w = s.wallets.get(d.walletId)?.meta;
      if (!w)
        throw new EngineError("NOT_FOUND", {
          field: `${at}.destination.walletId`,
          detail: d.walletId,
        });
      const org = w.organization === true;
      if (org !== (d.kind === "company_wallet"))
        throw new EngineError("VALIDATION", {
          field: `${at}.destination.walletId`,
          detail: org
            ? "this is an organization wallet"
            : "this is not an organization wallet",
        });
      return {
        ...m,
        destination: {
          ...d,
          address: d.address?.trim() ? d.address : w.address,
        },
      };
    });
  const gives = fix("gives");
  const receives = fix("receives");
  const fiat = deal.fiat;
  if (fiat?.destination === "company_account")
    checkCompanyAccount("deal.fiat.accountRef", fiat.accountRef);
  if (fiat?.destination === "customer_account")
    assertRefSafe("deal.fiat.accountRef", fiat.accountRef);
  return { ...deal, gives, receives };
}

function buildSnapshot(
  vault: Vault,
  subjectId: string | null,
  deal: Deal,
): DealSnapshot {
  const s = vault.state;
  const subject = subjectId ? (s.subjects.get(subjectId)?.meta ?? null) : null;
  const org = s.config.org;
  const used = new Set<string>();
  for (const m of [...deal.gives, ...deal.receives])
    if (m.destination?.kind === "company_account" && m.destination.accountRef)
      used.add(m.destination.accountRef);
  if (deal.fiat?.destination === "company_account" && deal.fiat.accountRef)
    used.add(deal.fiat.accountRef);
  const referenceRates: DealSnapshot["referenceRates"] = [];
  for (const m of [...deal.gives, ...deal.receives])
    if (m.referenceRate)
      referenceRates.push({
        movementId: m.id,
        asset: m.asset,
        ...m.referenceRate,
      });
  return stripUndefined({
    postedAt: vault.now(),
    customer: subject
      ? {
          id: subject.id,
          localNo: subject.localNo,
          kind: subject.kind,
          displayName: subject.displayName,
          legalName: subject.legalName,
          docType: subject.docType,
          docNumber: subject.docNumber,
          docCountry: subject.docCountry,
          kycStatus: subject.kycStatus,
          kycLevel: subject.kycLevel,
          kycOverridden: subject.kycOverridden,
          kycVerifiedAt: subject.verifiedAt,
        }
      : null,
    operator: { ...deal.operator },
    org: {
      displayName: org.displayName,
      legalName: org.legalName,
      address: org.address ?? "",
      taxId: org.taxId ?? "",
      registrationNumber: org.registrationNumber ?? "",
      phone: org.phone ?? "",
      email: org.email ?? "",
      accounts: (org.companyAccounts ?? []).filter((a) => used.has(a.id)),
    },
    referenceRates,
  });
}

/** Keys with undefined values would serialize away anyway; drop them now. */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Wallet ids a deal touches, with the side each is on (for wallet-tx links). */
export function dealWalletSides(
  deal: Deal | null | undefined,
): Map<string, "from" | "to" | "both"> {
  const out = new Map<string, "from" | "to" | "both">();
  if (!deal) return out;
  const add = (id: string | null | undefined, side: "from" | "to") => {
    if (!id) return;
    const prev = out.get(id);
    out.set(id, prev && prev !== side ? "both" : side);
  };
  for (const m of [...deal.gives, ...deal.receives]) {
    add(m.sourceWalletId, "from");
    add(m.destination?.walletId, "to");
  }
  return out;
}
