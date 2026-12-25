import type ExcelJS from "exceljs";
import {
  ORDER_STATUSES,
  orderTerms,
  type OrderMeta,
  type Subject,
  type Transaction,
} from "../schema/index.ts";
import type { Vault } from "../vault/vault.ts";
import { clientCode, residenceCode } from "./mica-client-id.ts";
import type { ExportDataset, ExportTx } from "./scope.ts";

/**
 * Best-effort column mapping to Delegated Regulation (EU) 2025/1140 Annex
 * tables. Not a certified national competent authority filing format.
 *
 * A cell is filled only when the vault holds the value the Annex asks for.
 * Otherwise it stays blank and the Manifest lists the column, how many rows
 * are blank and why. Vault values that help trace a row sit in `internal*`
 * columns after the Annex columns.
 */
export const MICA_RTS_DISCLAIMER =
  "Best-effort mapping to Delegated Regulation (EU) 2025/1140 Annex Tables 2–4. Not a certified national competent authority filing format.";

export const MICA_RTS_COMPLETENESS =
  'This export is incomplete wherever a GAP line below lists a column. A blank cell means the vault does not hold the value (or it does not apply); no other value was put in its place. Complete the gaps before using the tables as MiCA records. Columns starting with "internal" are vault values for tracing and are not Annex fields.';

const TABLE2_NOTE =
  "Orders sheet: Annex Table 2. One row per agreed asset, as the NEWO event at the time the order was opened; orderStatus and the remaining and traded quantities are as of this export. requested, quoted, funded and sourcing are ACTI; fulfilled and cancelled are INAC. An exchange gives a SELL row per asset the client gives (record suffix G) and a BUYI row per asset received (suffix R). A cancelled order has no CAME row, because the vault does not record whether the client asked for the cancellation.";
const TABLE3_NOTE =
  "Transactions sheet: Annex Table 3, trades only (buy, sell, exchange), one row per asset movement. An exchange is a sale of each asset the client gives (record suffix G) and a purchase of each asset received (suffix R), joined by complexTradeComponentId. A void is a CANC row with the record number of the trade it cancels. An adjustment is a CANC row for the replaced trade and a NEWT row with a new record number. When no counterparty is recorded the other side is this desk, shown as DESK in internalBuyer or internalSeller.";
const TABLE4_NOTE =
  "On-chain sheet: Annex Table 4. Rows flagged on-chain or carrying a chain transaction hash. transactionRecordNumber links to Table 3 and is blank for transfers, which have no Table 3 record. Void rows are left out because the transfer they copy is already listed.";
const NO_COLUMN_NOTE =
  "Annex fields with no column in this export: Table 2 fields 2, 3, 6-9, 14, 15, 17-19, 30-40; Table 3 fields 3, 7, 11-14, 16, 20-26, 34-36, 41-45. They are not mapped; treat them as gaps.";

type Row = Record<string, string>;
type Col = { header: string; key: string; width: number };

/** Header, width and, for Annex columns that can be blank, the reason. */
type Spec = [header: string, width: number, gap?: string];

const DTI_GAP =
  "the vault holds no ISO 24165 Digital Token Identifier; the desk's own asset code is in internalAssetCode";
const CLASS_GAP = "the vault does not classify assets as ART, EMT or OT";
const CAPACITY_GAP =
  "the vault does not record whether the desk dealt as DEAL, MTCH or AOTC";
const PARTY_GAP =
  "either this desk is the party and the vault holds no LEI for it, or the client has no usable identifier; see the internal party and basis columns";
const PERSON_GAP =
  "not applicable to legal entities and to this desk, or not recorded for the person";

const ORDER_SPEC: Spec[] = [
  [
    "clientIdentificationCode",
    26,
    "no valid LEI or national identifier is recorded and CONCAT cannot be built; see internalClientIdBasis",
  ],
  ["tradingCapacity", 14, CAPACITY_GAP],
  ["dateAndTime", 30, "the recorded time cannot be read"],
  ["cryptoAssetIdentificationCode", 20, DTI_GAP],
  ["cryptoAssetClassification", 16, CLASS_GAP],
  ["orderIdentificationCode", 36],
  ["newOrderOrCancellation", 14],
  ["price", 14, "no rate was agreed on the order"],
  ["priceCurrency", 10, "no rate was agreed on the order"],
  ["priceNotation", 10, "no rate was agreed on the order"],
  ["buySellIndicator", 10],
  ["orderStatus", 10],
  ["quantityNotation", 10],
  [
    "quantityCurrency",
    10,
    "not applicable: quantities are numbers of units (UNIT)",
  ],
  [
    "initialQuantity",
    16,
    "the order record was changed after entry and the original quantity is not kept; the current one is in internalQuantity",
  ],
  [
    "remainingQuantity",
    16,
    "the booked transaction is not confirmed as fulfilling the order, or was later voided or adjusted",
  ],
  [
    "tradedQuantity",
    16,
    "the booked transaction is not confirmed as fulfilling the order, or was later voided or adjusted",
  ],
  ["countryOfResidence", 10, "residency or nationality is not recorded"],
  ["internalClientId", 34],
  ["internalClientIdBasis", 30],
  ["internalOrderNo", 10],
  ["internalOrderId", 34],
  ["internalOrderStatus", 12],
  ["internalAssetCode", 12],
  ["internalNetwork", 12],
  ["internalQuantity", 16],
  ["internalClosedAt", 30],
  ["internalFulfilmentTxId", 34],
];

const TX_SPEC: Spec[] = [
  ["transactionStatus", 12],
  ["transactionRecordNumber", 36],
  [
    "executingEntityIdentificationCode",
    24,
    "the vault holds no LEI for this desk",
  ],
  [
    "caspCoveredByRegulation20231114",
    14,
    "the vault does not record whether this desk is authorised under Regulation (EU) 2023/1114",
  ],
  ["buyerIdentificationCode", 26, PARTY_GAP],
  ["buyerFirstNames", 18, PERSON_GAP],
  ["buyerSurnames", 18, PERSON_GAP],
  ["buyerDateOfBirth", 14, PERSON_GAP],
  ["sellerIdentificationCode", 26, PARTY_GAP],
  ["sellerFirstNames", 18, PERSON_GAP],
  ["sellerSurnames", 18, PERSON_GAP],
  ["sellerDateOfBirth", 14, PERSON_GAP],
  ["tradingDateTime", 30, "the recorded time cannot be read"],
  ["tradingCapacity", 14, CAPACITY_GAP],
  ["quantity", 16, "no quantity is recorded for this movement"],
  ["quantityCurrency", 10, "not applicable: quantities are numbers of units"],
  ["price", 14, "the ledger records no price for this asset"],
  ["priceCurrency", 10, "the ledger records no price for this asset"],
  [
    "tradingPlatformForCryptoAsset",
    14,
    "the vault holds no MIC and does not record whether the asset is admitted to trading (XOFF or XXXX)",
  ],
  [
    "complexTradeComponentId",
    34,
    "not applicable: the trade has a single asset movement",
  ],
  ["cryptoAssetIdentificationCode", 20, DTI_GAP],
  [
    "cryptoAssetFullName",
    20,
    "the asset is not named in the vault's asset list",
  ],
  ["cryptoAssetClassification", 16, CLASS_GAP],
  ["internalAssetCode", 12],
  ["internalBuyer", 34],
  ["internalBuyerIdBasis", 30],
  ["internalSeller", 34],
  ["internalSellerIdBasis", 30],
  ["internalTransactionNo", 10],
  ["internalTransactionId", 34],
  ["internalCancelledById", 34],
];

const ADDRESS_GAP =
  "no wallet address is recorded for this side of the movement";

const ONCHAIN_SPEC: Spec[] = [
  [
    "transactionHash",
    72,
    "the recorded reference is missing or is not a chain hash; see internalReference",
  ],
  ["walletAddresses", 48, ADDRESS_GAP],
  [
    "smartContractAddresses",
    20,
    "the vault does not hold smart contract addresses",
  ],
  [
    "timestamp",
    30,
    "the vault does not hold the block creation time; the booking time is not a substitute",
  ],
  [
    "quantityToCurrentTotalSupply",
    16,
    "the vault does not hold the asset's total supply; the quantity moved is in internalQuantity",
  ],
  ["tokenId", 14, DTI_GAP],
  [
    "networkFee",
    14,
    "the vault holds the fees charged to clients, not the network fee paid for the block",
  ],
  ["feeLimit", 12, "the vault does not hold it"],
  ["dataSize", 12, "the vault does not hold it"],
  ["to", 48, ADDRESS_GAP],
  ["from", 48, ADDRESS_GAP],
  ["currency", 10, DTI_GAP],
  [
    "transactionRecordNumber",
    36,
    "the row is a transfer without a Table 3 record, or one hash covers an exchange and cannot be tied to one of its assets",
  ],
  ["internalAssetCode", 14],
  ["internalQuantity", 16],
  ["internalNetwork", 12],
  ["internalReference", 34],
  ["internalTransactionNo", 10],
  ["internalTransactionId", 34],
];

const toCols = (spec: Spec[]): Col[] =>
  spec.map(([header, width]) => ({ header, key: header, width }));

/** Annex Table 2 — orders. */
export const MICA_RTS_ORDERS_COLUMNS: Col[] = toCols(ORDER_SPEC);
/** Annex Table 3 — transactions. */
export const MICA_RTS_TX_COLUMNS: Col[] = toCols(TX_SPEC);
/** Annex Table 4 — on-chain data. */
export const MICA_RTS_ONCHAIN_COLUMNS: Col[] = toCols(ONCHAIN_SPEC);

/** YYYY-MM-DDThh:mm:ss.ddddddZ; digits beyond the record are zeros. */
export function rtsDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const frac = /\.(\d+)/.exec(iso)?.[1] ?? "";
  return `${d.toISOString().slice(0, 19)}.${frac.slice(0, 6).padEnd(6, "0")}Z`;
}

/** {ALPHANUM-n}: vault ids without the hyphen. */
const alnum = (id: string): string => id.replaceAll("-", "");

/**
 * Chain hash shapes: 32-byte hex (EVM, Bitcoin, Tron, TON), base58 Solana
 * signature, base64 TON hash. txRef also holds bank and desk references.
 */
function chainHash(ref: string | null | undefined): string {
  const v = ref?.trim() ?? "";
  return /^(0x)?[0-9a-f]{64}$/i.test(v) ||
    /^[1-9A-HJ-NP-Za-km-z]{86,88}$/.test(v) ||
    /^[A-Za-z0-9+/_-]{43}=$/.test(v)
    ? v
    : "";
}

const TRADES: readonly string[] = ["buy", "sell", "exchange"];

/** One asset movement of a trade, from the client's perspective. */
interface Leg {
  /** gives: the client sells the asset; receives: the client buys it. */
  side: "gives" | "receives";
  /** "" for a single-movement trade, else G001 / R001 … */
  suffix: string;
  movementId: string | null;
  asset: string;
  qty: string;
  price: string | null;
}

/** Number the legs per side; a lone leg needs no suffix. */
function withSuffix<T extends { side: "gives" | "receives" }>(
  legs: T[],
): (T & { suffix: string })[] {
  const n = { gives: 0, receives: 0 };
  return legs.map((leg) => {
    const no = String(++n[leg.side]).padStart(3, "0");
    const letter = leg.side === "gives" ? "G" : "R";
    return { ...leg, suffix: legs.length > 1 ? `${letter}${no}` : "" };
  });
}

function tradeLegs(vault: Vault, t: Transaction): Leg[] {
  if (!TRADES.includes(t.direction)) return [];
  const legs: Omit<Leg, "suffix">[] = [];
  if (t.deal) {
    for (const side of ["gives", "receives"] as const)
      for (const m of t.deal[side])
        legs.push({
          side,
          movementId: m.id,
          asset: m.asset,
          qty: m.qty ?? "",
          price: m.rate ?? null,
        });
  } else {
    legs.push({
      side: t.direction === "buy" ? "receives" : "gives",
      movementId: null,
      asset: t.asset,
      qty: t.qty,
      price: t.price,
    });
    // The row has one price, for `asset`; none is derived for the second.
    if (t.direction === "exchange" && t.assetOut)
      legs.push({
        side: "receives",
        movementId: null,
        asset: t.assetOut,
        qty: t.qtyOut ?? "",
        price: null,
      });
  }
  // A fiat leg is money, not a crypto-asset transaction.
  const fiat = new Set(vault.state.assets.fiat.map((a) => a.code));
  return withSuffix(legs.filter((l) => !fiat.has(l.asset.toUpperCase())));
}

type Party = { label: string; subject?: Subject; basis?: string };

function parties(vault: Vault, t: Transaction): [client: Party, other: Party] {
  const named = (id: string): Party => ({
    label: id,
    subject: vault.state.subjects.get(id)?.meta,
  });
  const desk: Party = {
    label: "DESK",
    basis: "blank: no LEI held for the desk",
  };
  // An internal row without a client is the desk's own trade.
  const client = t.primarySubjectId ? named(t.primarySubjectId) : desk;
  const other = t.counterpartySubjectId
    ? named(t.counterpartySubjectId)
    : t.primarySubjectId
      ? desk
      : { label: "NOT RECORDED", basis: "blank: counterparty not recorded" };
  return [client, other];
}

function partyCells(role: "buyer" | "seller", p: Party): Row {
  const id = p.basis ? { code: "", basis: p.basis } : clientCode(p.subject);
  const person = p.subject?.kind === "natural_person" ? p.subject : undefined;
  const internal = role === "buyer" ? "internalBuyer" : "internalSeller";
  return {
    [`${role}IdentificationCode`]: id.code,
    [`${role}FirstNames`]: person?.firstName ?? "",
    [`${role}Surnames`]: person?.lastName ?? "",
    [`${role}DateOfBirth`]: person?.dob ?? "",
    [internal]: p.label,
    [`${internal}IdBasis`]: id.basis,
  };
}

function tradeRows(
  vault: Vault,
  t: Transaction,
  cancelledBy: Transaction | null,
): Row[] {
  const legs = tradeLegs(vault, t);
  const [client, other] = parties(vault, t);
  return legs.map((leg) => ({
    transactionStatus: cancelledBy ? "CANC" : "NEWT",
    transactionRecordNumber: alnum(t.id) + leg.suffix,
    ...partyCells("buyer", leg.side === "receives" ? client : other),
    ...partyCells("seller", leg.side === "receives" ? other : client),
    tradingDateTime: rtsDateTime(t.bookedAt),
    quantity: leg.qty,
    price: leg.price ?? "",
    priceCurrency: leg.price ? t.quoteCcy : "",
    complexTradeComponentId: legs.length > 1 ? alnum(t.id) : "",
    cryptoAssetFullName:
      vault.state.assets.crypto.find(
        (a) => a.code.toUpperCase() === leg.asset.toUpperCase(),
      )?.name ?? "",
    internalAssetCode: leg.asset,
    internalTransactionNo: String(t.localNo),
    internalTransactionId: t.id,
    internalCancelledById: cancelledBy?.id ?? "",
  }));
}

/** "transfer_in: 2, fee: 1" */
function tally(keys: string[]): string {
  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  return [...counts].map(([k, n]) => `${k}: ${n}`).join(", ");
}

const plural = (n: number, one: string): string =>
  `${n} ${one}${n === 1 ? "" : "s"}`;

function transactionTable(vault: Vault, data: ExportDataset) {
  const rows: Row[] = [];
  const skipped: string[] = [];
  const inScope = new Set(data.transactions.map((t) => t.id));
  let replacedElsewhere = 0;
  for (const t of data.transactions) {
    const before = rows.length;
    // Void and adjustment rows both cancel the row they replace; the void row
    // itself is only a copy of it.
    const replaced = t.replacesId ? vault.state.txs.get(t.replacesId) : null;
    if (replaced) rows.push(...tradeRows(vault, replaced, t));
    if (t.status !== "void") rows.push(...tradeRows(vault, t, null));
    if (rows.length === before) skipped.push(t.direction);
    else if (t.replacedById && !inScope.has(t.replacedById))
      replacedElsewhere += 1;
  }
  let coverage = `${plural(data.transactions.length, "ledger row")} in scope gave ${plural(rows.length, "record")}.`;
  if (skipped.length)
    coverage += ` ${plural(skipped.length, "ledger row")} not in Table 3 because no crypto-asset was bought, sold or exchanged (${tally(skipped)}).`;
  if (replacedElsewhere)
    coverage += ` ${plural(replacedElsewhere, "trade")} listed as NEWT was later voided or adjusted by a row outside this scope, so the CANC record is missing here.`;
  return { rows, coverage };
}

function onChainRow(t: ExportTx, over: Row): Row {
  return {
    walletAddresses: over.to ?? "",
    internalTransactionNo: String(t.localNo),
    internalTransactionId: t.id,
    ...over,
  };
}

function onChainRowsOf(vault: Vault, t: ExportTx): Row[] {
  const address = (id: string | null | undefined): string =>
    id ? (vault.state.wallets.get(id)?.meta.address ?? "") : "";
  const legs = tradeLegs(vault, t);

  if (t.deal) {
    return legs.flatMap((leg) => {
      const m = t.deal![leg.side].find((x) => x.id === leg.movementId)!;
      // Settlement events carry the latest reference for the movement.
      const ref =
        t.operational.settlement.movements.find((x) => x.movementId === m.id)
          ?.transferRef ||
        // The row's own reference is this movement's only if it is the only one.
        (legs.length === 1 ? t.txRef : "");
      const hash = chainHash(ref);
      if (!hash && !t.onChain) return [];
      return [
        onChainRow(t, {
          transactionHash: hash,
          from: address(m.sourceWalletId),
          to:
            m.destination?.address?.trim() || address(m.destination?.walletId),
          transactionRecordNumber: alnum(t.id) + leg.suffix,
          internalAssetCode: leg.asset,
          internalQuantity: leg.qty,
          internalNetwork: m.network,
          internalReference: ref || t.txRef,
        }),
      ];
    });
  }

  const hash = chainHash(t.txRef);
  if (!hash && !t.onChain) return [];
  // An exchange booked as a plain row has one reference and one wallet pair
  // for two assets; nothing says which asset they belong to.
  const split = t.direction === "exchange";
  return [
    onChainRow(t, {
      transactionHash: hash,
      from: split ? "" : address(t.fromWalletId),
      to: split ? "" : address(t.toWalletId),
      transactionRecordNumber: legs.length && !split ? alnum(t.id) : "",
      internalAssetCode: split ? `${t.asset} > ${t.assetOut}` : t.asset,
      internalQuantity: split ? `${t.qty} > ${t.qtyOut}` : t.qty,
      internalNetwork: t.network ?? "",
      internalReference: t.txRef,
    }),
  ];
}

function onChainTable(vault: Vault, data: ExportDataset) {
  const rows: Row[] = [];
  const skipped: string[] = [];
  for (const t of data.transactions) {
    const own = t.status === "void" ? [] : onChainRowsOf(vault, t);
    if (own.length) rows.push(...own);
    else skipped.push(t.status === "void" ? "void" : t.direction);
  }
  let coverage = `${plural(rows.length, "record")}.`;
  if (skipped.length)
    coverage += ` ${plural(skipped.length, "ledger row")} not in Table 4: void copies, or rows with no on-chain flag and no chain hash (${tally(skipped)}).`;
  return { rows, coverage };
}

const ORDER_STATUS_CODE: Record<(typeof ORDER_STATUSES)[number], string> = {
  requested: "ACTI",
  quoted: "ACTI",
  funded: "ACTI",
  sourcing: "ACTI",
  fulfilled: "INAC",
  cancelled: "INAC",
};

/** Remaining and traded quantity, where the order's state settles them. */
function progress(vault: Vault, o: OrderMeta, qty: string): [string, string] {
  if (o.status === "fulfilled") {
    const replaced = [...vault.state.txs.values()].some(
      (t) => t.replacesId !== null && t.replacesId === o.fulfilmentTxId,
    );
    return replaced ? ["", ""] : ["0", qty];
  }
  if (o.customerTxId) return ["", ""];
  return o.status === "cancelled" ? ["0", "0"] : [qty, "0"];
}

function orderRows(vault: Vault, o: OrderMeta): Row[] {
  if (!TRADES.includes(o.side)) return [];
  const terms = orderTerms(o);
  const legs = withSuffix([
    ...terms.gives.map((r) => ({ ...r, side: "gives" as const })),
    ...terms.receives.map((r) => ({ ...r, side: "receives" as const })),
  ]);
  const subject = vault.state.subjects.get(o.subjectId)?.meta;
  const id = clientCode(subject);
  // Every other step adds one event and one revision; an edit of the terms
  // adds only a revision, and the earlier quantity is not kept.
  const edited = o.rev > o.events.length;
  return legs.map((leg) => {
    const [remaining, traded] = progress(vault, o, leg.qty);
    return {
      clientIdentificationCode: id.code,
      dateAndTime: rtsDateTime(o.openedAt),
      orderIdentificationCode: alnum(o.id) + leg.suffix,
      newOrderOrCancellation: "NEWO",
      price: leg.quotedRate ?? "",
      priceCurrency: leg.quotedRate ? o.quoteCcy : "",
      priceNotation: leg.quotedRate ? "MONE" : "",
      buySellIndicator: leg.side === "receives" ? "BUYI" : "SELL",
      orderStatus: ORDER_STATUS_CODE[o.status],
      quantityNotation: "UNIT",
      initialQuantity: edited ? "" : leg.qty,
      remainingQuantity: remaining,
      tradedQuantity: traded,
      countryOfResidence: residenceCode(subject),
      internalClientId: o.subjectId,
      internalClientIdBasis: id.basis,
      internalOrderNo: String(o.localNo),
      internalOrderId: o.id,
      internalOrderStatus: o.status,
      internalAssetCode: leg.asset,
      internalNetwork: leg.network ?? "",
      internalQuantity: leg.qty,
      internalClosedAt: o.closedAt ? rtsDateTime(o.closedAt) : "",
      internalFulfilmentTxId: o.fulfilmentTxId ?? "",
    };
  });
}

function orderTable(vault: Vault, data: ExportDataset) {
  const rows: Row[] = [];
  const skipped: string[] = [];
  for (const o of data.orders) {
    const own = orderRows(vault, o);
    if (own.length) rows.push(...own);
    else skipped.push(o.side);
  }
  let coverage = `${plural(data.orders.length, "order")} in scope gave ${plural(rows.length, "record")}.`;
  if (skipped.length)
    coverage += ` ${plural(skipped.length, "order")} not in Table 2 because it is not an order to buy, sell or exchange (${tally(skipped)}).`;
  return { rows, coverage };
}

/** One line per Annex column that has blank cells. */
function gapNotes(sheet: string, spec: Spec[], rows: Row[]) {
  return spec.flatMap(([header, , reason]): [string, string][] => {
    if (header.startsWith("internal")) return [];
    const blank = rows.filter((r) => !r[header]).length;
    if (!blank) return [];
    return [
      [
        `gap ${sheet}.${header}`,
        `Blank in ${blank} of ${rows.length} rows: ${reason ?? "not recorded"}.`,
      ],
    ];
  });
}

export interface MicaRtsExport {
  orders: Row[];
  transactions: Row[];
  onChain: Row[];
  notes: [key: string, value: string][];
}

export function buildMicaRts(vault: Vault, data: ExportDataset): MicaRtsExport {
  const orders = orderTable(vault, data);
  const txs = transactionTable(vault, data);
  const onChain = onChainTable(vault, data);
  return {
    orders: orders.rows,
    transactions: txs.rows,
    onChain: onChain.rows,
    notes: [
      ["export_profile", "mica_rts"],
      ["mica_rts_disclaimer", MICA_RTS_DISCLAIMER],
      ["mica_rts_completeness", MICA_RTS_COMPLETENESS],
      [
        "timestamp_format",
        "UTC, YYYY-MM-DDThh:mm:ss.ddddddZ. Digits finer than the vault recorded are zeros.",
      ],
      [
        "mica_rts_client_ids",
        "LEI for legal entities. For persons the recorded MiCA client identifier, unchanged; check that it starts with the nationality code. Without one, the Art. 9(6) CONCAT code, which is allowed only if no higher-priority national identifier exists: check every row whose basis is CONCAT.",
      ],
      ["mica_rts_table2", TABLE2_NOTE],
      ["mica_rts_table2_coverage", orders.coverage],
      ["mica_rts_table3", TABLE3_NOTE],
      ["mica_rts_table3_coverage", txs.coverage],
      ["mica_rts_table4", TABLE4_NOTE],
      ["mica_rts_table4_coverage", onChain.coverage],
      ["mica_rts_fields_left_out", NO_COLUMN_NOTE],
      ...gapNotes("Orders", ORDER_SPEC, orders.rows),
      ...gapNotes("Transactions", TX_SPEC, txs.rows),
      ...gapNotes("On-chain", ONCHAIN_SPEC, onChain.rows),
    ],
  };
}

/** Append MiCA RTS provenance notes under the Manifest DOCUMENT CONTROL block. */
export function appendMicaRtsManifestNotes(
  manifest: ExcelJS.Worksheet,
  startRow: number,
  notes: MicaRtsExport["notes"],
): number {
  let row = startRow;
  for (const [key, value] of notes) {
    for (const [col, text] of [
      [1, key.toUpperCase()],
      [2, value],
    ] as const) {
      const cell = manifest.getCell(row, col);
      cell.value = text;
      cell.alignment = { vertical: "top", wrapText: true };
    }
    row += 1;
  }
  return row;
}
