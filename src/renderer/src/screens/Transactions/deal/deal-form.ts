import {
  minorToMajor,
  newTxId,
  type CommissionMode,
  type Deal,
  type DealDestinationKind,
  type DealFiatDestination,
  type DealFiatMethod,
  type DealIssue,
  type DealMovement,
  type DealType,
  type DealValuationCcy,
} from "@apollo/engine/deal";
import type { Locale, SourceOfFunds } from "@apollo/engine/schema";
import type { DealCalculation } from "@apollo/engine/deal";
import {
  decimalToMinor,
  formatMinor,
  fromInputDateTime,
  nowLocalInput,
  toInputDateTime,
} from "../../../lib/format";
import type { DealOrderPrefill } from "./order-prefill";

/**
 * Form state of the customer deal form and its two-way mapping to the
 * engine's `deal` block. Money is typed in major units (2 decimals) and sent
 * as integer minor units; quantities and rates stay decimal strings. All
 * totals come from calculateDeal, never from here.
 */

export type DealSide = "gives" | "receives";

export interface MovementForm {
  /** Stable row id: settlement events point at it. */
  id: string;
  asset: string;
  network: string;
  qty: string;
  rate: string;
  destKind: DealDestinationKind;
  walletId: string;
  address: string;
  accountRef: string;
  /** Gives rows only: the customer wallet the crypto leaves from. */
  sourceWalletId: string;
  transferRef: string;
}

export interface ServiceForm {
  id: string;
  name: string;
  /** Major units. */
  price: string;
}

export interface DealFormState {
  txId: string;
  type: DealType;
  valuationCcy: DealValuationCcy;
  operatorId: string | null;
  operatorName: string;
  customerId: string;
  /** datetime-local values in the workspace time zone. */
  bookedAt: string;
  dueAt: string;
  endedAt: string;
  gives: MovementForm[];
  receives: MovementForm[];
  services: ServiceForm[];
  /** Major units. */
  exchangeCommission: string;
  networkCommission: string;
  otherExpenses: string;
  otherExpensesDescription: string;
  commissionMode: CommissionMode;
  /** fixed: major units; percent: percent of the base. Empty = none. */
  commissionInput: string;
  /** Percent; empty = the pack default. */
  vatRate: string;
  fiatMethod: DealFiatMethod | "";
  fiatDestination: DealFiatDestination | "";
  fiatAccountRef: string;
  fiatRailRef: string;
  sourceOfFunds: SourceOfFunds | "";
  sourceOfFundsText: string;
  customerComment: string;
  /** Internal; never printed. */
  note: string;
  txRef: string;
  venue: string;
  fee: string;
  /** Applied with tx.signature.set right after posting. */
  signed: boolean;
}

/** What every section gets. */
export interface DealFormApi {
  f: DealFormState;
  set: <K extends keyof DealFormState>(k: K, v: DealFormState[K]) => void;
  update: (fn: (f: DealFormState) => DealFormState) => void;
  /** First message for any of the paths (engine failure, issue, bad input). */
  errFor: (...paths: string[]) => string | null;
  calc: DealCalculation;
  locale: Locale;
}

/** Which rows a type carries. */
export function sidesOf(type: DealType): {
  gives: boolean;
  receives: boolean;
  services: boolean;
} {
  return {
    gives: type === "sell" || type === "exchange",
    receives: type === "buy" || type === "exchange",
    services: type === "consultancy",
  };
}

/** Destination kinds valid for a side: the customer sends to the company. */
export function destinationKinds(side: DealSide): DealDestinationKind[] {
  return side === "gives"
    ? ["company_wallet", "company_account"]
    : ["customer_wallet", "customer_account"];
}

export function newRowId(prefix: string): string {
  return `${prefix}${globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function emptyMovement(side: DealSide): MovementForm {
  return {
    id: newRowId(side === "gives" ? "g" : "r"),
    asset: "",
    network: "",
    qty: "",
    rate: "",
    destKind: destinationKinds(side)[0]!,
    walletId: "",
    address: "",
    accountRef: "",
    sourceWalletId: "",
    transferRef: "",
  };
}

export function emptyService(): ServiceForm {
  return { id: newRowId("s"), name: "", price: "" };
}

export function newDealForm(opts: {
  tz: string;
  customerId: string | null;
  valuationCcy: DealValuationCcy;
}): DealFormState {
  return {
    txId: newTxId(),
    type: "buy",
    valuationCcy: opts.valuationCcy,
    operatorId: null,
    operatorName: "",
    customerId: opts.customerId ?? "",
    bookedAt: nowLocalInput(opts.tz),
    dueAt: "",
    endedAt: "",
    gives: [],
    receives: [emptyMovement("receives")],
    services: [],
    exchangeCommission: "",
    networkCommission: "",
    otherExpenses: "",
    otherExpensesDescription: "",
    commissionMode: "percent",
    commissionInput: "",
    vatRate: "",
    fiatMethod: "",
    fiatDestination: "",
    fiatAccountRef: "",
    fiatRailRef: "",
    sourceOfFunds: "",
    sourceOfFundsText: "",
    customerComment: "",
    note: "",
    txRef: "",
    venue: "",
    fee: "",
    signed: false,
  };
}

/**
 * Change the type. Rows the new type needs are kept; when a needed side is
 * empty the rows of the other side move over with a destination valid for
 * their new side, so a buy typed as a sell by mistake keeps its assets.
 */
export function switchType(f: DealFormState, type: DealType): DealFormState {
  if (type === f.type) return f;
  const need = sidesOf(type);
  // Moved rows get new ids: settlement events point at row ids, and a row
  // that changes side is a different movement.
  const move = (rows: MovementForm[], side: DealSide) =>
    rows.map((m) => ({
      ...m,
      id: newRowId(side === "gives" ? "g" : "r"),
      destKind: destinationKinds(side)[0]!,
      walletId: "",
      address: "",
      accountRef: "",
      sourceWalletId: "",
    }));
  let gives = need.gives ? f.gives : [];
  let receives = need.receives ? f.receives : [];
  // Rows only change side when the old side is no longer needed (buy ↔
  // sell); an exchange keeps both sides and starts the empty one fresh.
  if (need.gives && gives.length === 0)
    gives =
      f.receives.length && !need.receives
        ? move(f.receives, "gives")
        : [emptyMovement("gives")];
  if (need.receives && receives.length === 0)
    receives =
      f.gives.length && !need.gives
        ? move(f.gives, "receives")
        : [emptyMovement("receives")];
  const services = need.services
    ? f.services.length
      ? f.services
      : [emptyService()]
    : [];
  // Payment methods differ by direction; a sell pays out, the rest pay in.
  const flowChanged = (f.type === "sell") !== (type === "sell");
  return withUniqueRowIds({
    ...f,
    type,
    gives,
    receives,
    services,
    ...(flowChanged
      ? { fiatMethod: "", fiatDestination: "", fiatAccountRef: "" }
      : {}),
  });
}

/**
 * Every row on every side has its own id (calculateDeal refuses duplicates).
 * The first holder of an id keeps it, so saved rows keep their settlement
 * history; any later duplicate gets a fresh id.
 */
export function withUniqueRowIds(f: DealFormState): DealFormState {
  const seen = new Set<string>();
  let changed = false;
  const fix = <T extends { id: string }>(rows: T[], prefix: string): T[] =>
    rows.map((r) => {
      if (r.id && !seen.has(r.id)) {
        seen.add(r.id);
        return r;
      }
      changed = true;
      let id = newRowId(prefix);
      while (seen.has(id)) id = newRowId(prefix);
      seen.add(id);
      return { ...r, id };
    });
  const gives = fix(f.gives, "g");
  const receives = fix(f.receives, "r");
  const services = fix(f.services, "s");
  return changed ? { ...f, gives, receives, services } : f;
}

const trimOrNull = (v: string): string | null => (v.trim() ? v.trim() : null);

/** Percent with up to two decimals → basis points ("20" → 2000). */
export function percentToBps(v: string): number | null {
  return decimalToMinor(v, 2);
}

/** "13500.00" → "13500"; "0.50" → "0.5". */
export function trimZeros(v: string): string {
  return v.includes(".") ? v.replace(/\.?0+$/, "") : v;
}

/**
 * Form → the `deal` block the engine stores. Bad money input becomes a
 * VALIDATION issue on its field and counts as missing for the calculation.
 */
export function toDeal(
  f: DealFormState,
  offset: string,
): { deal: Deal; invalid: DealIssue[] } {
  const invalid: DealIssue[] = [];
  const money = (field: string, v: string): number | null => {
    const s = v.trim();
    if (!s) return null;
    const n = decimalToMinor(s, 2);
    if (n === null)
      invalid.push({ code: "VALIDATION", field, detail: "number" });
    return n;
  };
  const need = sidesOf(f.type);
  const movement =
    (side: DealSide) =>
    (m: MovementForm): DealMovement => {
      const wallet = m.destKind.endsWith("_wallet");
      return {
        id: m.id,
        asset: m.asset.trim().toUpperCase(),
        network: m.network.trim(),
        qty: trimOrNull(m.qty),
        rate: trimOrNull(m.rate),
        destination: wallet
          ? {
              kind: m.destKind,
              walletId: m.walletId || null,
              address: m.walletId ? null : trimOrNull(m.address),
            }
          : { kind: m.destKind, accountRef: trimOrNull(m.accountRef) },
        sourceWalletId: side === "gives" ? m.sourceWalletId || null : null,
        transferRef: trimOrNull(m.transferRef),
      };
    };
  const commissionText = f.commissionInput.trim();
  let commissionInput: string | null = null;
  if (commissionText) {
    if (f.commissionMode === "fixed") {
      const minor = money(
        "deal.charges.companyCommission.input",
        commissionText,
      );
      commissionInput = minor === null ? null : String(minor);
    } else if (/^\d+(\.\d+)?$/.test(commissionText)) {
      commissionInput = commissionText;
    } else {
      invalid.push({
        code: "VALIDATION",
        field: "deal.charges.companyCommission.input",
        detail: "number",
      });
    }
  }
  let vatRateBps: number | null = null;
  if (f.vatRate.trim()) {
    vatRateBps = percentToBps(f.vatRate.trim());
    if (vatRateBps === null || vatRateBps > 10_000) {
      invalid.push({
        code: "VALIDATION",
        field: "deal.charges.vatRateBps",
        detail: "vat",
      });
      vatRateBps = null;
    }
  }
  const fiatIn = f.type !== "sell";
  const deal: Deal = {
    version: 1,
    type: f.type,
    valuationCcy: f.valuationCcy,
    operator: { id: f.operatorId, name: f.operatorName.trim() },
    dueAt: f.dueAt ? fromInputDateTime(f.dueAt, offset) : null,
    gives: need.gives ? f.gives.map(movement("gives")) : [],
    receives: need.receives ? f.receives.map(movement("receives")) : [],
    services: need.services
      ? f.services.map((s, i) => ({
          id: s.id,
          name: s.name.trim(),
          priceMinor: money(`deal.services.${i}.priceMinor`, s.price),
        }))
      : [],
    charges: {
      exchangeCommissionMinor: money(
        "deal.charges.exchangeCommissionMinor",
        f.exchangeCommission,
      ),
      networkCommissionMinor: money(
        "deal.charges.networkCommissionMinor",
        f.networkCommission,
      ),
      otherExpensesMinor: money(
        "deal.charges.otherExpensesMinor",
        f.otherExpenses,
      ),
      otherExpensesDescription: trimOrNull(f.otherExpensesDescription),
      companyCommission:
        commissionInput !== null
          ? { mode: f.commissionMode, input: commissionInput }
          : null,
      vatRateBps,
    },
    fiat: {
      method: f.fiatMethod || null,
      destination: f.fiatDestination || null,
      accountRef: f.fiatDestination ? trimOrNull(f.fiatAccountRef) : null,
      railRef: trimOrNull(f.fiatRailRef),
      sourceOfFunds: fiatIn ? f.sourceOfFunds || null : null,
      sourceOfFundsText: fiatIn ? trimOrNull(f.sourceOfFundsText) : null,
    },
    customerComment: f.customerComment.trim(),
  };
  return { deal, invalid };
}

const major = (minor: number | null | undefined): string =>
  minor == null ? "" : trimZeros(minorToMajor(minor));

function movementForm(m: DealMovement, side: DealSide): MovementForm {
  const d = m.destination;
  return {
    id: m.id,
    asset: m.asset,
    network: m.network,
    qty: m.qty ?? "",
    rate: m.rate ?? "",
    destKind: d?.kind ?? destinationKinds(side)[0]!,
    walletId: d?.walletId ?? "",
    // A posted row carries the address filled from the wallet record; the
    // form keeps only what the operator chose.
    address: d?.walletId ? "" : (d?.address ?? ""),
    accountRef: d?.accountRef ?? "",
    sourceWalletId: m.sourceWalletId ?? "",
    transferRef: m.transferRef ?? "",
  };
}

/** A stored transaction (draft or posted row) with a deal → form state. */
export function dealFormFrom(
  src: {
    id: string;
    bookedAt: string;
    endedAt?: string | null;
    primarySubjectId: string | null;
    note: string;
    txRef: string;
    venue: string;
    fee: string | null;
    deal: Deal;
  },
  opts: { newId: boolean },
): DealFormState {
  const d = src.deal;
  const c = d.charges;
  const cc = c.companyCommission;
  const f = d.fiat;
  return withUniqueRowIds({
    txId: opts.newId ? newTxId() : src.id,
    type: d.type,
    valuationCcy: d.valuationCcy,
    operatorId: d.operator.id,
    operatorName: d.operator.name,
    customerId: src.primarySubjectId ?? "",
    bookedAt: toInputDateTime(src.bookedAt),
    dueAt: d.dueAt ? toInputDateTime(d.dueAt) : "",
    endedAt: src.endedAt ? toInputDateTime(src.endedAt) : "",
    gives: d.gives.map((m) => movementForm(m, "gives")),
    receives: d.receives.map((m) => movementForm(m, "receives")),
    services: d.services.map((s) => ({
      id: s.id,
      name: s.name,
      price: major(s.priceMinor),
    })),
    exchangeCommission: major(c.exchangeCommissionMinor),
    networkCommission: major(c.networkCommissionMinor),
    otherExpenses: major(c.otherExpensesMinor),
    otherExpensesDescription: c.otherExpensesDescription ?? "",
    commissionMode: cc?.mode ?? "percent",
    commissionInput:
      cc?.input == null
        ? ""
        : cc.mode === "fixed"
          ? /^\d+$/.test(cc.input)
            ? major(Number(cc.input))
            : cc.input
          : cc.input,
    vatRate:
      c.vatRateBps == null ? "" : trimZeros(formatMinor(c.vatRateBps, 2)),
    fiatMethod: f?.method ?? "",
    fiatDestination: f?.destination ?? "",
    fiatAccountRef: f?.accountRef ?? "",
    fiatRailRef: f?.railRef ?? "",
    sourceOfFunds: f?.sourceOfFunds ?? "",
    sourceOfFundsText: f?.sourceOfFundsText ?? "",
    customerComment: d.customerComment,
    note: src.note,
    txRef: src.txRef,
    venue: src.venue,
    fee: src.fee ?? "",
    signed: false,
  });
}

/** Linked client order → the form, without retyping (see order-prefill.ts). */
export function applyOrderPrefill(
  f: DealFormState,
  p: DealOrderPrefill,
  tz: string,
): DealFormState {
  const rows = (side: DealSide, list: DealOrderPrefill["gives"]) =>
    list.map((m) => ({
      ...emptyMovement(side),
      asset: m.asset,
      network: m.network ?? "",
      qty: m.qty ?? "",
      rate: m.rate ?? "",
    }));
  const need = sidesOf(p.type);
  return withUniqueRowIds({
    ...f,
    type: p.type,
    valuationCcy: p.valuationCcy,
    customerId: p.customerId,
    operatorId: p.operatorId ?? f.operatorId,
    dueAt: p.dueDate ? `${p.dueDate}T23:59` : f.dueAt,
    gives: need.gives
      ? p.gives.length
        ? rows("gives", p.gives)
        : [emptyMovement("gives")]
      : [],
    receives: need.receives
      ? p.receives.length
        ? rows("receives", p.receives)
        : [emptyMovement("receives")]
      : [],
    services: need.services
      ? p.services.length
        ? p.services.map((s) => ({
            ...emptyService(),
            name: s.name,
            price: major(s.priceMinor),
          }))
        : [emptyService()]
      : [],
    bookedAt: f.bookedAt || nowLocalInput(tz),
  });
}

/** Engine failure fields that name a mirrored ledger key → the form field. */
export function formFieldOf(field: string | null | undefined): string | null {
  if (!field) return null;
  switch (field) {
    case "primarySubjectId":
      return "customer";
    case "sourceOfFunds":
      return "deal.fiat.sourceOfFunds";
    case "sourceOfFundsText":
      return "deal.fiat.sourceOfFundsText";
    case "providedAmountMinor":
    case "providedAsset":
    case "providedRail":
    case "disbursedRail":
    case "settlement":
      return "deal.fiat.method";
    case "providedAccountRef":
      return "deal.fiat.accountRef";
    case "providedRailRef":
      return "deal.fiat.railRef";
    case "asset":
    case "qty":
    case "direction":
      return "deal";
  }
  const ref = /^(deal\.(?:gives|receives)\.\d+)\.referenceRate$/.exec(field);
  if (ref) return `${ref[1]}.rate`;
  return field;
}

/** DOM id for a field path, so issues can move focus to their input. */
export function fieldDomId(path: string): string {
  return `deal-f-${path.replace(/[^A-Za-z0-9]+/g, "-")}`;
}

/** Ids of the description/error elements tied to an input. */
export function fieldA11y(path: string, error: string | null) {
  const id = fieldDomId(path);
  return {
    id,
    // Explicit as well as <label for>: the name must never fall back to
    // the placeholder.
    "aria-labelledby": `${id}-label`,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  } as const;
}

/**
 * How the Operator field works: "pick" a workspace member, "fixed" to the
 * local vault's account, or "guest" typing a name (vaults with no account).
 */
export type OperatorMode = "pick" | "fixed" | "guest";

const OPERATOR_KEY = "opendram.deal.operatorName";

/** Guest operators type their name once per computer. */
export function rememberedOperatorName(): string {
  try {
    return globalThis.localStorage?.getItem(OPERATOR_KEY) ?? "";
  } catch {
    return "";
  }
}

export function rememberOperatorName(name: string): void {
  try {
    if (name.trim())
      globalThis.localStorage?.setItem(OPERATOR_KEY, name.trim());
  } catch {
    // Storage may be unavailable; the name is then asked again next time.
  }
}
