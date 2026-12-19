import type { Locale } from "../schema/enums.ts";
import { DEFAULT_TIMEZONE } from "../schema/enums.ts";
import type {
  Deal,
  DealDestination,
  DealMovement,
  DealSnapshot,
  DealTotals,
} from "../schema/deal.ts";
import type { Transaction } from "../schema/transaction.ts";
import { EngineError } from "../protocol/errors.ts";
import { offsetOf } from "../vault/time.ts";
import type { Vault } from "../vault/vault.ts";
import {
  instructionCopy,
  instructionEnum,
  type InstructionCopy,
} from "./instruction-copy.ts";
import { fill } from "./copy.ts";

/**
 * The customer instruction as plain data: every printed label and value,
 * already localised and formatted. The PDF renderer only lays this out, so
 * tests assert content here without parsing PDF bytes.
 *
 * Everything comes from the posted row and its frozen `deal.snapshot` (plus
 * the row's own chain neighbours for void/correction markers). Nothing reads
 * the current customer, operator, organisation or rates, and nothing reads
 * the operational events (customer-signed, settlement), so a reprint is
 * identical whatever happened later. Internal notes, KYT, risk and hashes are
 * never read.
 */

export interface InstructionField {
  key: string;
  label: string;
  value: string;
}

export interface InstructionColumn {
  key: string;
  label: string;
  align: "left" | "right";
  /** Relative width; the renderer scales to the page. */
  width: number;
}

export interface InstructionTable {
  key: "gives" | "receives" | "services";
  title: string;
  columns: InstructionColumn[];
  rows: string[][];
  totalLabel: string;
  total: string;
  totalMinor: number;
}

export interface InstructionAmountRow {
  key: string;
  label: string;
  /** Secondary text, e.g. "1% of 11,200,000.00" or the expense description. */
  detail: string;
  value: string;
  minor: number | null;
  emphasis: boolean;
}

export type InstructionStatusKind =
  "current" | "correction" | "void" | "voided" | "superseded";

export interface InstructionSignature {
  key: "customer" | "operator";
  role: string;
  name: string;
  signatureLabel: string;
  nameLabel: string;
  dateLabel: string;
}

export interface InstructionModel {
  language: Locale;
  txId: string;
  txNo: number;
  dealType: Deal["type"];
  currency: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  dateTime: string;
  status: {
    kind: InstructionStatusKind;
    /** Large page mark for void/superseded documents, else null. */
    mark: string | null;
    /** Explanatory banner, else null. */
    banner: string | null;
    /** The related row: the voided/corrected original, or the row that
     * replaced this one. Void and adjustment rows keep the original's number,
     * so the id is what tells them apart. */
    relatedNo: number | null;
    relatedId: string | null;
  };
  company: {
    name: string;
    /** Display name when it differs from the legal name, else "". */
    tradingName: string;
    fields: InstructionField[];
  };
  details: { title: string; fields: InstructionField[] };
  tables: InstructionTable[];
  payment: { title: string; fields: InstructionField[] } | null;
  charges: { title: string; rows: InstructionAmountRow[] };
  summary: { title: string; rows: InstructionAmountRow[]; note: string | null };
  comment: { title: string; text: string } | null;
  confirmation: string;
  signatures: [InstructionSignature, InstructionSignature];
  footer: string;
  pageLabel: string;
}

// ---- formatting --------------------------------------------------------------

function separators(locale: Locale): { group: string; decimal: string } {
  // CLDR: hy and ru group with a no-break space and use a decimal comma.
  return locale === "en"
    ? { group: ",", decimal: "." }
    : { group: "\u00a0", decimal: "," };
}

function group(int: string, sep: string): string {
  return int.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** Minor units (2 decimals) → "11,350,600.00" (en) / "11 350 600,00" (hy, ru). */
export function formatMinor(minor: number, locale: Locale): string {
  const { group: g, decimal } = separators(locale);
  const neg = minor < 0;
  const abs = Math.abs(Math.trunc(minor));
  const int = String(Math.floor(abs / 100));
  const frac = String(abs % 100).padStart(2, "0");
  return `${neg ? "-" : ""}${group(int, g)}${decimal}${frac}`;
}

/** A decimal string as stored ("28000", "0.015") with grouping and locale decimal mark. */
export function formatDecimal(
  value: string | null | undefined,
  locale: Locale,
): string {
  if (value === null || value === undefined || value === "") return "—";
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!m) return value;
  const { group: g, decimal } = separators(locale);
  return `${m[1]}${group(m[2]!, g)}${m[3] ? decimal + m[3] : ""}`;
}

function bpsToPercent(bps: number, locale: Locale): string {
  const int = Math.floor(bps / 100);
  const frac = bps % 100;
  const raw = frac
    ? `${int}.${String(frac).padStart(2, "0").replace(/0$/, "")}`
    : String(int);
  return formatDecimal(raw, locale);
}

/** "02.09.2026 13:50 (UTC+04:00)" in the given IANA zone. */
export function formatDateTime(iso: string, timezone: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  let tz = timezone;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
  } catch {
    tz = DEFAULT_TIMEZONE;
  }
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("day")}.${get("month")}.${get("year")} ${get("hour")}:${get("minute")} (UTC${offsetOf(tz, date)})`;
}

// ---- building -------------------------------------------------------------------

/** The posted row to print, or a clear engine error (field txId). */
export function instructionRow(vault: Vault, txId: string): Transaction {
  const tx = vault.state.txs.get(txId);
  if (!tx) {
    if (vault.state.drafts.has(txId))
      throw new EngineError("VALIDATION", {
        field: "txId",
        detail:
          "a draft has no customer instruction; post the transaction first",
      });
    throw new EngineError("NOT_FOUND", { field: "txId", detail: txId });
  }
  if (!tx.deal)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "only deal transactions have a customer instruction",
    });
  if (!tx.deal.snapshot || !tx.deal.totals)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "the posted deal has no snapshot to print from",
    });
  return tx;
}

function statusOf(
  vault: Vault,
  tx: Transaction,
  copy: InstructionCopy,
): InstructionModel["status"] {
  const noOf = (id: string | null) =>
    (id && vault.state.txs.get(id)?.localNo) || null;
  if (tx.status === "void") {
    const no = noOf(tx.replacesId);
    return {
      kind: "void",
      mark: copy.markVoid,
      banner: fill(copy.bannerVoidRow, {
        no: no ?? "—",
        id: tx.replacesId ?? "—",
      }),
      relatedNo: no,
      relatedId: tx.replacesId,
    };
  }
  let replacedBy: Transaction | null = null;
  for (const other of vault.state.txs.values())
    if (other.replacesId === tx.id) replacedBy = other;
  if (replacedBy) {
    const voided = replacedBy.status === "void";
    return {
      kind: voided ? "voided" : "superseded",
      mark: voided ? copy.markVoid : copy.markSuperseded,
      banner: fill(voided ? copy.bannerVoided : copy.bannerSuperseded, {
        no: replacedBy.localNo,
        id: replacedBy.id,
      }),
      relatedNo: replacedBy.localNo,
      relatedId: replacedBy.id,
    };
  }
  if (tx.status === "adjustment") {
    const no = noOf(tx.replacesId);
    return {
      kind: "correction",
      mark: null,
      banner: fill(copy.bannerCorrection, {
        no: no ?? "—",
        id: tx.replacesId ?? "—",
      }),
      relatedNo: no,
      relatedId: tx.replacesId,
    };
  }
  return {
    kind: "current",
    mark: null,
    banner: null,
    relatedNo: null,
    relatedId: null,
  };
}

function accountText(
  snapshot: DealSnapshot,
  id: string | null | undefined,
): string {
  if (!id) return "—";
  const acc = snapshot.org.accounts.find((a) => a.id === id);
  if (!acc) return id;
  return [acc.label, acc.bank, acc.account, acc.ccy.toUpperCase()]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" · ");
}

function destinationText(
  locale: Locale,
  snapshot: DealSnapshot,
  d: DealDestination | null | undefined,
): string {
  if (!d) return "—";
  const kind = instructionEnum(locale, "destination", d.kind);
  let ref: string;
  if (d.kind === "company_account") ref = accountText(snapshot, d.accountRef);
  else if (d.kind === "customer_account") ref = d.accountRef?.trim() || "—";
  else ref = d.address?.trim() || "—";
  return `${kind}: ${ref}`;
}

function movementTable(
  key: "gives" | "receives",
  title: string,
  rows: DealMovement[],
  total: number,
  ctx: {
    locale: Locale;
    copy: InstructionCopy;
    ccy: string;
    snapshot: DealSnapshot;
  },
): InstructionTable {
  const { locale, copy, ccy, snapshot } = ctx;
  return {
    key,
    title,
    columns: [
      { key: "no", label: copy.colNo, align: "right", width: 16 },
      { key: "asset", label: copy.colAsset, align: "left", width: 38 },
      { key: "network", label: copy.colNetwork, align: "left", width: 46 },
      { key: "qty", label: copy.colQty, align: "right", width: 58 },
      {
        key: "rate",
        label: fill(copy.colRate, { ccy }),
        align: "right",
        width: 76,
      },
      {
        key: "value",
        label: fill(copy.colValue, { ccy }),
        align: "right",
        width: 74,
      },
      {
        key: "destination",
        label: copy.colDestination,
        align: "left",
        width: 199,
      },
    ],
    rows: rows.map((m, i) => [
      String(i + 1),
      m.asset || "—",
      m.network || "—",
      formatDecimal(m.qty, locale),
      formatDecimal(m.rate, locale),
      formatMinor(m.valueMinor ?? 0, locale),
      destinationText(locale, snapshot, m.destination),
    ]),
    totalLabel: copy.subtotal,
    total: formatMinor(total, locale),
    totalMinor: total,
  };
}

function amount(
  key: string,
  label: string,
  minor: number,
  locale: Locale,
  opts: { detail?: string; emphasis?: boolean } = {},
): InstructionAmountRow {
  return {
    key,
    label,
    detail: opts.detail ?? "",
    value: formatMinor(minor, locale),
    minor,
    emphasis: opts.emphasis ?? false,
  };
}

/**
 * Build the document model for one posted deal row. Throws the same engine
 * errors as the export (drafts, non-deal rows, unknown ids).
 */
export function buildInstructionModel(
  vault: Vault,
  txId: string,
  language: Locale,
): InstructionModel {
  const tx = instructionRow(vault, txId);
  const deal = tx.deal!;
  const snapshot = deal.snapshot!;
  const totals: DealTotals = deal.totals!;
  const locale = language;
  const copy = instructionCopy(locale);
  const ccy = deal.valuationCcy;
  const money = (minor: number) => `${formatMinor(minor, locale)} ${ccy}`;
  const org = snapshot.org;
  const customer = snapshot.customer;
  const operatorName =
    snapshot.operator.name.trim() || deal.operator.name.trim();

  // ---- company + details ------------------------------------------------------
  const companyFields: InstructionField[] = [
    { key: "address", label: copy.address, value: org.address },
    { key: "taxId", label: copy.taxId, value: org.taxId },
    {
      key: "registrationNumber",
      label: copy.registrationNumber,
      value: org.registrationNumber,
    },
    { key: "phone", label: copy.phone, value: org.phone },
    { key: "email", label: copy.email, value: org.email },
  ].filter((f) => f.value.trim() !== "");
  const legal = org.legalName.trim() || org.displayName;

  const dateTime = formatDateTime(tx.bookedAt, vault.timezone);
  const kyc = customer
    ? `${instructionEnum(locale, "kycStatus", customer.kycStatus)} · ${instructionEnum(locale, "kycLevel", customer.kycLevel)}`
    : "—";
  const docText = customer
    ? [
        instructionEnum(locale, "docType", customer.docType),
        customer.docNumber.trim(),
        customer.docCountry,
      ]
        .filter(Boolean)
        .join(" · ")
    : "—";
  const details: InstructionField[] = [
    // The number and date/time head the document (subtitle, dateTime).
    { key: "txId", label: copy.txId, value: tx.id },
    {
      key: "txType",
      label: copy.txType,
      value: instructionEnum(locale, "dealType", deal.type),
    },
    {
      key: "customer",
      label: copy.customer,
      value: customer ? customer.legalName.trim() || customer.displayName : "—",
    },
    {
      key: "customerId",
      label: copy.customerId,
      value: customer ? `№ ${customer.localNo} · ${customer.id}` : "—",
    },
    { key: "document", label: copy.document, value: docText },
    { key: "kyc", label: copy.kycAtPosting, value: kyc },
    { key: "operator", label: copy.operator, value: operatorName || "—" },
    {
      key: "dueAt",
      label: copy.dueAt,
      value: deal.dueAt
        ? formatDateTime(deal.dueAt, vault.timezone)
        : copy.notSet,
    },
  ];

  // ---- rows ---------------------------------------------------------------------
  const ctx = { locale, copy, ccy, snapshot };
  const tables: InstructionTable[] = [];
  if (deal.type === "sell" || deal.type === "exchange")
    tables.push(
      movementTable("gives", copy.gives, deal.gives, totals.givesMinor, ctx),
    );
  if (deal.type === "buy" || deal.type === "exchange")
    tables.push(
      movementTable(
        "receives",
        copy.receives,
        deal.receives,
        totals.receivesMinor,
        ctx,
      ),
    );
  if (deal.type === "consultancy")
    tables.push({
      key: "services",
      title: copy.services,
      columns: [
        { key: "no", label: copy.colNo, align: "right", width: 18 },
        { key: "service", label: copy.colService, align: "left", width: 389 },
        {
          key: "price",
          label: fill(copy.colPrice, { ccy }),
          align: "right",
          width: 100,
        },
      ],
      rows: deal.services.map((s, i) => [
        String(i + 1),
        s.name.trim() || "—",
        formatMinor(s.priceMinor ?? 0, locale),
      ]),
      totalLabel: copy.subtotal,
      total: formatMinor(totals.servicesMinor, locale),
      totalMinor: totals.servicesMinor,
    });

  // ---- payment ------------------------------------------------------------------
  let payment: InstructionModel["payment"] = null;
  const fiat = deal.fiat;
  if (
    fiat &&
    (fiat.method || fiat.destination || fiat.accountRef || fiat.railRef)
  ) {
    const fields: InstructionField[] = [];
    if (fiat.method)
      fields.push({
        key: "method",
        label: deal.type === "sell" ? copy.payoutMethod : copy.paymentMethod,
        value: instructionEnum(locale, "method", fiat.method),
      });
    if (fiat.destination || fiat.accountRef) {
      const ref =
        fiat.destination === "company_account"
          ? accountText(snapshot, fiat.accountRef)
          : fiat.accountRef?.trim() || "—";
      fields.push({
        key: "account",
        label: copy.fiatAccount,
        value: fiat.destination
          ? `${instructionEnum(locale, "destination", fiat.destination)}: ${ref}`
          : ref,
      });
    }
    if (fiat.railRef?.trim())
      fields.push({
        key: "railRef",
        label: copy.railRef,
        value: fiat.railRef.trim(),
      });
    payment = { title: copy.payment, fields };
  }

  // ---- charges ------------------------------------------------------------------
  const ch = deal.charges;
  const charges: InstructionAmountRow[] = [
    amount(
      "exchangeCommission",
      copy.exchangeCommission,
      ch.exchangeCommissionMinor ?? 0,
      locale,
    ),
    amount(
      "networkCommission",
      copy.networkCommission,
      ch.networkCommissionMinor ?? 0,
      locale,
    ),
  ];
  if ((ch.otherExpensesMinor ?? 0) > 0 || ch.otherExpensesDescription?.trim())
    charges.push(
      amount(
        "otherExpenses",
        copy.otherExpenses,
        ch.otherExpensesMinor ?? 0,
        locale,
        {
          detail: ch.otherExpensesDescription?.trim() ?? "",
        },
      ),
    );
  charges.push(
    amount(
      "reimbursement",
      copy.reimbursement,
      totals.reimbursementMinor,
      locale,
    ),
  );
  const cc = ch.companyCommission;
  charges.push(
    amount(
      "companyCommission",
      copy.companyCommission,
      totals.commissionMinor,
      locale,
      {
        detail:
          cc?.mode === "percent"
            ? fill(copy.commissionPercent, {
                rate: formatDecimal(cc.input ?? "0", locale),
                base: money(totals.commissionBaseMinor),
              })
            : cc?.mode === "fixed"
              ? copy.commissionFixed
              : "",
      },
    ),
  );
  charges.push(
    amount("compensation", copy.compensation, totals.compensationMinor, locale),
  );
  charges.push(
    amount(
      "vat",
      fill(copy.vat, { rate: bpsToPercent(totals.vatRateBps, locale) }),
      totals.vatMinor,
      locale,
      {
        detail: fill(copy.vatOn, { base: money(totals.vatBaseMinor) }),
      },
    ),
  );
  charges.push(
    amount("chargesTotal", copy.chargesTotal, totals.chargesMinor, locale, {
      emphasis: true,
    }),
  );

  // ---- summary ------------------------------------------------------------------
  const summary: InstructionAmountRow[] = [];
  let note: string | null = null;
  switch (deal.type) {
    case "buy":
      summary.push(
        amount("gross", copy.buyGross, totals.grossMinor, locale),
        amount("charges", copy.feesAndCharges, totals.chargesMinor, locale),
        amount("payable", copy.totalPayable, totals.payableMinor ?? 0, locale, {
          emphasis: true,
        }),
      );
      break;
    case "consultancy":
      summary.push(
        amount("gross", copy.servicesTotal, totals.grossMinor, locale),
        amount("charges", copy.feesAndCharges, totals.chargesMinor, locale),
        amount("payable", copy.totalPayable, totals.payableMinor ?? 0, locale, {
          emphasis: true,
        }),
      );
      break;
    case "sell":
      summary.push(
        amount("gross", copy.sellGross, totals.grossMinor, locale),
        amount("deductions", copy.sellDeductions, totals.chargesMinor, locale),
        amount("payout", copy.sellPayout, totals.payoutMinor ?? 0, locale, {
          emphasis: true,
        }),
      );
      break;
    case "exchange": {
      const diff =
        totals.differenceMinor ?? totals.givesMinor - totals.receivesMinor;
      const higher =
        totals.higherSide ??
        (diff > 0 ? "gives" : diff < 0 ? "receives" : "equal");
      const signed = `${diff > 0 ? "+" : ""}${formatMinor(diff, locale)}`;
      summary.push(
        amount("gives", copy.exGives, totals.givesMinor, locale),
        amount("receives", copy.exReceives, totals.receivesMinor, locale),
        {
          key: "difference",
          label: copy.exDifference,
          detail:
            higher === "gives"
              ? copy.exHigherGives
              : higher === "receives"
                ? copy.exHigherReceives
                : copy.exEqual,
          value: signed,
          minor: diff,
          emphasis: false,
        },
        amount(
          "payable",
          copy.exPayable,
          totals.payableMinor ?? totals.chargesMinor,
          locale,
          {
            emphasis: true,
          },
        ),
      );
      note = copy.exNote;
      break;
    }
  }

  const comment = deal.customerComment.trim()
    ? {
        title: copy.comment,
        text: deal.customerComment.replace(/\r\n?/g, "\n").trim(),
      }
    : null;

  return {
    language: locale,
    txId: tx.id,
    txNo: tx.localNo,
    dealType: deal.type,
    currency: ccy,
    title: copy.title,
    subtitle: fill(copy.subtitle, { no: tx.localNo }),
    dateLabel: copy.dateTime,
    dateTime,
    status: statusOf(vault, tx, copy),
    company: {
      name: legal,
      tradingName:
        org.displayName.trim() && org.displayName.trim() !== legal
          ? org.displayName.trim()
          : "",
      fields: companyFields,
    },
    details: { title: copy.details, fields: details },
    tables,
    payment,
    charges: { title: `${copy.charges}, ${ccy}`, rows: charges },
    summary: { title: `${copy.summary}, ${ccy}`, rows: summary, note },
    comment,
    confirmation: copy.confirmation,
    signatures: [
      {
        key: "customer",
        role: copy.sigCustomer,
        name: customer ? customer.legalName.trim() || customer.displayName : "",
        signatureLabel: copy.sigSignature,
        nameLabel: copy.sigName,
        dateLabel: copy.sigDate,
      },
      {
        key: "operator",
        role: copy.sigOperator,
        name: operatorName,
        signatureLabel: copy.sigSignature,
        nameLabel: copy.sigName,
        dateLabel: copy.sigDate,
      },
    ],
    footer: fill(copy.footer, { no: tx.localNo, id: tx.id }),
    pageLabel: copy.page,
  };
}
