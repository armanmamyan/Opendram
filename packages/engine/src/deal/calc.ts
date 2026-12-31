import Big from "big.js";
import {
  AM_VAT_RATE_BPS,
  DISBURSED_RAILS,
  PROVIDED_RAILS,
  type DealType,
} from "../schema/enums.ts";
import {
  DEAL_MINOR_DECIMALS,
  type Deal,
  type DealMovement,
  type DealTotals,
} from "../schema/deal.ts";
import { packVatRateBpsDefault, type PackRules } from "../schema/pack.ts";

/**
 * The one deal calculation, shared by the live preview (renderer), draft
 * saves, posting and the customer document. Pure: zod-free, Node-free, only
 * big.js decimal arithmetic. Never throws on incomplete input: missing or
 * malformed numbers count as zero and show up in `issues`.
 */

const MAX = Number.MAX_SAFE_INTEGER;
const MINOR_FACTOR = new Big(10).pow(DEAL_MINOR_DECIMALS);
const ROUND_HALF_UP = 1 as const; // Big.roundHalfUp

export interface DealCalcOptions {
  /** VAT rate when the deal does not set one: dealDefaultVatRateBps(packId). */
  defaultVatRateBps: number;
}

/** A problem that blocks posting. Drafts may hold any of these. */
export interface DealIssue {
  code: "REQUIRED" | "VALIDATION";
  /** Path inside the transaction, e.g. "deal.receives.0.qty". */
  field: string;
  detail: string;
}

export interface DealCalculation {
  /** The input with every computed field (line values, commission base and
   * amount, totals) filled in. Inputs are untouched. */
  deal: Deal;
  totals: DealTotals;
  /** Posting blockers found without vault access, in form order. */
  issues: DealIssue[];
}

/**
 * VAT default from pack economics rules. A pack id string is accepted for
 * fixtures that have not loaded a pack yet (AM-2026 → 20 %, else 0).
 */
export function dealDefaultVatRateBps(
  pack: string | { rules?: PackRules },
): number {
  if (typeof pack === "string") return pack === "AM-2026" ? AM_VAT_RATE_BPS : 0;
  return packVatRateBpsDefault(pack);
}

/** "11200000.50" (major units) → 1120000050. Null when not a decimal string. */
export function majorToMinor(major: string): number | null {
  const b = big(major);
  if (!b) return null;
  const n = Number(b.times(MINOR_FACTOR).round(0, ROUND_HALF_UP).toFixed(0));
  return Number.isSafeInteger(n) ? n : null;
}

/** 1120000050 → "11200000.50". */
export function minorToMajor(minor: number): string {
  return new Big(minor).div(MINOR_FACTOR).toFixed(DEAL_MINOR_DECIMALS);
}

/** qty × rate in minor units, rounded half-up. Null if either is missing. */
export function lineValueMinor(
  qty: string | null | undefined,
  rate: string | null | undefined,
): number | null {
  const q = big(qty);
  const r = big(rate);
  if (!q || !r) return null;
  return toSafe(q.times(r).times(MINOR_FACTOR).round(0, ROUND_HALF_UP));
}

/** Which side the commission base and the gross value come from. */
export function grossSide(type: DealType): "gives" | "receives" | "services" {
  if (type === "buy") return "receives";
  if (type === "consultancy") return "services";
  return "gives";
}

/** Who pays the fiat leg: the customer pays (in) or the desk pays out. */
export function fiatFlow(type: DealType): "in" | "out" {
  return type === "sell" ? "out" : "in";
}

export function calculateDeal(
  input: Deal,
  options: DealCalcOptions,
): DealCalculation {
  const issues: DealIssue[] = [];
  let overflow = false;
  const safe = (b: Big): number => {
    const n = toSafe(b);
    if (n === null) {
      overflow = true;
      return 0;
    }
    return n;
  };

  const line = (m: DealMovement): DealMovement => {
    const v = lineValueMinor(m.qty, m.rate);
    if (v === null && big(m.qty) && big(m.rate)) overflow = true;
    return { ...m, valueMinor: v ?? 0 };
  };
  const gives = input.gives.map(line);
  const receives = input.receives.map(line);
  const services = input.services;

  // Gross = sum of the ROUNDED line values, so printed rows reconcile.
  const sum = (xs: number[]) => xs.reduce((a, b) => a.plus(b), new Big(0));
  const givesMinor = safe(sum(gives.map((m) => m.valueMinor ?? 0)));
  const receivesMinor = safe(sum(receives.map((m) => m.valueMinor ?? 0)));
  const servicesMinor = safe(sum(services.map((s) => s.priceMinor ?? 0)));

  const side = grossSide(input.type);
  const grossMinor =
    side === "receives"
      ? receivesMinor
      : side === "services"
        ? servicesMinor
        : givesMinor;

  const c = input.charges;
  const reimbursementMinor = safe(
    sum([
      c.exchangeCommissionMinor ?? 0,
      c.networkCommissionMinor ?? 0,
      c.otherExpensesMinor ?? 0,
    ]),
  );

  // Company commission: fixed minor amount, or percent of the base.
  const commissionBaseMinor = grossMinor;
  const cc = c.companyCommission ?? null;
  let commissionMinor = 0;
  if (cc) {
    const value = big(cc.input);
    if (value) {
      commissionMinor =
        cc.mode === "percent"
          ? safe(
              new Big(commissionBaseMinor)
                .times(value)
                .div(100)
                .round(0, ROUND_HALF_UP),
            )
          : safe(value.round(0, ROUND_HALF_UP));
    }
  }
  const compensationMinor = safe(sum([reimbursementMinor, commissionMinor]));

  const vatRateBps = c.vatRateBps ?? options.defaultVatRateBps;
  const vatBaseMinor =
    input.type === "consultancy"
      ? safe(sum([servicesMinor, compensationMinor]))
      : compensationMinor;
  const vatMinor = safe(
    new Big(vatBaseMinor).times(vatRateBps).div(10_000).round(0, ROUND_HALF_UP),
  );
  const chargesMinor = safe(sum([compensationMinor, vatMinor]));

  let payableMinor: number | null = null;
  let payoutMinor: number | null = null;
  let differenceMinor: number | null = null;
  let higherSide: DealTotals["higherSide"] = null;
  let fiatMinor: number;
  switch (input.type) {
    case "buy":
    case "consultancy":
      payableMinor = safe(sum([grossMinor, chargesMinor]));
      fiatMinor = payableMinor;
      break;
    case "sell":
      payoutMinor = safe(new Big(grossMinor).minus(chargesMinor));
      fiatMinor = payoutMinor;
      break;
    case "exchange":
      // Never add both sides together and never book the difference as
      // commission: charges are payable separately in the valuation currency.
      differenceMinor = safe(new Big(givesMinor).minus(receivesMinor));
      higherSide =
        differenceMinor > 0
          ? "gives"
          : differenceMinor < 0
            ? "receives"
            : "equal";
      payableMinor = chargesMinor;
      fiatMinor = chargesMinor;
      break;
  }

  const totals: DealTotals = {
    vatRateBps,
    givesMinor,
    receivesMinor,
    servicesMinor,
    grossMinor,
    reimbursementMinor,
    commissionBaseMinor,
    commissionMinor,
    compensationMinor,
    vatBaseMinor,
    vatMinor,
    chargesMinor,
    payableMinor,
    payoutMinor,
    differenceMinor,
    higherSide,
    fiatMinor,
  };

  const deal: Deal = {
    ...input,
    gives,
    receives,
    charges: {
      ...c,
      ...(cc
        ? {
            companyCommission: {
              ...cc,
              baseMinor: commissionBaseMinor,
              amountMinor: commissionMinor,
            },
          }
        : {}),
    },
    totals,
  };

  collectIssues(deal, totals, issues);
  if (overflow)
    issues.push({
      code: "VALIDATION",
      field: "deal.totals",
      detail: "an amount is too large",
    });
  return { deal, totals, issues };
}

function collectIssues(deal: Deal, totals: DealTotals, out: DealIssue[]) {
  const req = (field: string, detail: string) =>
    out.push({ code: "REQUIRED", field, detail });
  const bad = (field: string, detail: string) =>
    out.push({ code: "VALIDATION", field, detail });

  if (!deal.operator.name.trim()) req("deal.operator.name", "operator name");

  const t = deal.type;
  const needs = {
    gives: t === "sell" || t === "exchange",
    receives: t === "buy" || t === "exchange",
    services: t === "consultancy",
  };
  for (const key of ["gives", "receives", "services"] as const) {
    const rows = deal[key];
    if (needs[key] && rows.length === 0)
      req(`deal.${key}`, `a ${t} needs at least one row`);
    if (!needs[key] && rows.length > 0)
      bad(`deal.${key}`, `a ${t} has no ${key} rows`);
  }

  const seen = new Set<string>();
  const ids = [
    ...deal.gives.map((r, i) => [r.id, `deal.gives.${i}.id`] as const),
    ...deal.receives.map((r, i) => [r.id, `deal.receives.${i}.id`] as const),
    ...deal.services.map((r, i) => [r.id, `deal.services.${i}.id`] as const),
  ];
  for (const [id, field] of ids) {
    if (seen.has(id)) bad(field, `duplicate row id ${id}`);
    seen.add(id);
  }

  for (const key of ["gives", "receives"] as const) {
    deal[key].forEach((m, i) => {
      const at = `deal.${key}.${i}`;
      if (!m.asset.trim()) req(`${at}.asset`, "asset");
      if (!m.network.trim()) req(`${at}.network`, "network");
      checkPositive(m.qty, `${at}.qty`, "quantity", req, bad);
      checkPositive(m.rate, `${at}.rate`, "agreed rate", req, bad);
      const d = m.destination;
      if (!d) {
        req(`${at}.destination`, "destination");
        return;
      }
      // The customer sends to the company; the company delivers to the customer.
      const owner = key === "gives" ? "company" : "customer";
      if (!d.kind.startsWith(`${owner}_`))
        bad(
          `${at}.destination.kind`,
          `${key} rows settle to a ${owner} account or wallet`,
        );
      if (d.kind.endsWith("_wallet")) {
        if (!d.walletId && !d.address?.trim())
          req(`${at}.destination.walletId`, "wallet or address");
        if (d.accountRef?.trim())
          bad(
            `${at}.destination.accountRef`,
            "a wallet destination has no account",
          );
      } else {
        if (!d.accountRef?.trim())
          req(`${at}.destination.accountRef`, "account reference");
        if (d.walletId || d.address?.trim())
          bad(
            `${at}.destination.walletId`,
            "an account destination has no wallet",
          );
      }
    });
  }

  deal.services.forEach((s, i) => {
    const at = `deal.services.${i}`;
    if (!s.name.trim()) req(`${at}.name`, "service name");
    if (s.priceMinor == null) req(`${at}.priceMinor`, "price");
    else if (s.priceMinor <= 0)
      bad(`${at}.priceMinor`, "price must be above zero");
  });

  const c = deal.charges;
  if ((c.otherExpensesMinor ?? 0) > 0 && !c.otherExpensesDescription?.trim())
    req("deal.charges.otherExpensesDescription", "describe the other expenses");
  const cc = c.companyCommission;
  if (cc) {
    const v = big(cc.input);
    if (cc.input == null || cc.input === "")
      req("deal.charges.companyCommission.input", "commission");
    else if (!v || v.lt(0))
      bad(
        "deal.charges.companyCommission.input",
        "commission must not be negative",
      );
    else if (cc.mode === "percent" && v.gt(100))
      bad(
        "deal.charges.companyCommission.input",
        "percent must be 100 or less",
      );
    else if (cc.mode === "fixed" && !v.eq(v.round(0)))
      bad(
        "deal.charges.companyCommission.input",
        "a fixed commission is a whole number of minor units",
      );
  }

  if (totals.payoutMinor !== null && totals.payoutMinor < 0)
    bad("deal.totals.payoutMinor", "charges exceed the gross value");

  const flow = fiatFlow(t);
  if (totals.fiatMinor !== 0) {
    const method = deal.fiat?.method;
    if (!method) req("deal.fiat.method", "payment method");
    else if (
      flow === "in"
        ? !(PROVIDED_RAILS as readonly string[]).includes(method)
        : !(DISBURSED_RAILS as readonly string[]).includes(method)
    )
      bad(
        "deal.fiat.method",
        flow === "in"
          ? "not a method the customer can pay with"
          : "not a method the desk can pay out with",
      );
    const dest = deal.fiat?.destination;
    if (dest) {
      const expected = flow === "in" ? "company_account" : "customer_account";
      if (dest !== expected)
        bad("deal.fiat.destination", `the fiat leg goes to a ${expected}`);
      if (!deal.fiat?.accountRef?.trim())
        req("deal.fiat.accountRef", "account reference");
    }
  }
}

function checkPositive(
  value: string | null | undefined,
  field: string,
  label: string,
  req: (f: string, d: string) => void,
  bad: (f: string, d: string) => void,
) {
  if (value == null || value === "") return req(field, label);
  const b = big(value);
  if (!b || b.lte(0)) bad(field, `${label} must be above zero`);
}

function big(v: string | null | undefined): Big | null {
  if (v == null || !/^-?\d+(\.\d+)?$/.test(v)) return null;
  return new Big(v);
}

function toSafe(b: Big): number | null {
  const n = Number(b.toFixed(0));
  return Number.isSafeInteger(n) && Math.abs(n) <= MAX ? n : null;
}
