import type ExcelJS from "exceljs";
import { utcMs } from "./cba.ts";
import type { ExportDataset } from "./scope.ts";

/**
 * Best-effort column mapping to Delegated Regulation (EU) 2025/1140 Annex
 * tables. Not a certified national competent authority filing format.
 */
export const MICA_RTS_DISCLAIMER =
  "Best-effort mapping to Delegated Regulation (EU) 2025/1140 Annex Tables 2–4. Not a certified national competent authority filing format.";

export const MICA_RTS_TABLE2_NOTE =
  "Orders sheet — mapped to Annex Table 2 (orders), UTC ISO 8601 timestamps.";
export const MICA_RTS_TABLE3_NOTE =
  "Transactions sheet — mapped to Annex Table 3 (transactions), UTC ISO 8601 timestamps.";
export const MICA_RTS_TABLE4_NOTE =
  "On-chain sheet — mapped to Annex Table 4 (on-chain data), UTC ISO 8601 timestamps.";

type Col = { header: string; key: string; width: number };

/** Annex Table 2 — orders. */
export const MICA_RTS_ORDERS_COLUMNS: Col[] = [
  { header: "recordNumber", key: "recordNumber", width: 12 },
  { header: "orderId", key: "orderId", width: 34 },
  { header: "clientIdentificationCode", key: "clientId", width: 34 },
  { header: "buySellIndicator", key: "side", width: 10 },
  { header: "tradingDateTime", key: "tradingDateTime", width: 28 },
  { header: "cryptoAssetIdentificationCode", key: "asset", width: 14 },
  { header: "quantity", key: "qty", width: 16 },
  { header: "price", key: "price", width: 14 },
  { header: "priceCurrency", key: "priceCurrency", width: 10 },
  { header: "orderStatus", key: "status", width: 12 },
  { header: "network", key: "network", width: 12 },
  { header: "closedAt", key: "closedAt", width: 28 },
  { header: "fulfilmentTxId", key: "fulfilmentTxId", width: 34 },
];

/** Annex Table 3 — transactions. */
export const MICA_RTS_TX_COLUMNS: Col[] = [
  { header: "transactionStatus", key: "transactionStatus", width: 12 },
  { header: "recordNumber", key: "recordNumber", width: 12 },
  { header: "transactionId", key: "transactionId", width: 34 },
  { header: "buyerIdentificationCode", key: "buyerId", width: 34 },
  { header: "sellerIdentificationCode", key: "sellerId", width: 34 },
  { header: "buyerName", key: "buyerName", width: 24 },
  { header: "sellerName", key: "sellerName", width: 24 },
  { header: "buyerDateOfBirth", key: "buyerDob", width: 14 },
  { header: "sellerDateOfBirth", key: "sellerDob", width: 14 },
  { header: "tradingDateTime", key: "tradingDateTime", width: 28 },
  { header: "tradingCapacity", key: "tradingCapacity", width: 12 },
  { header: "quantity", key: "quantity", width: 16 },
  { header: "price", key: "price", width: 14 },
  { header: "priceCurrency", key: "priceCurrency", width: 10 },
  { header: "cryptoAssetIdentificationCode", key: "asset", width: 14 },
  { header: "cryptoAssetFullName", key: "assetFullName", width: 18 },
  {
    header: "cryptoAssetClassification",
    key: "assetClassification",
    width: 16,
  },
  { header: "direction", key: "direction", width: 12 },
  { header: "notional", key: "notional", width: 16 },
  { header: "venue", key: "venue", width: 12 },
];

/** Annex Table 4 — on-chain data. */
export const MICA_RTS_ONCHAIN_COLUMNS: Col[] = [
  { header: "transactionHash", key: "transactionHash", width: 48 },
  { header: "recordNumber", key: "recordNumber", width: 12 },
  { header: "transactionId", key: "transactionId", width: 34 },
  { header: "From", key: "fromAddress", width: 48 },
  { header: "To", key: "toAddress", width: 48 },
  { header: "timestamp", key: "timestamp", width: 28 },
  { header: "networkFee", key: "networkFee", width: 14 },
  { header: "networkFeeCurrency", key: "networkFeeCurrency", width: 12 },
  { header: "currency", key: "currency", width: 10 },
  { header: "network", key: "network", width: 12 },
  { header: "onChain", key: "onChain", width: 8 },
];

function walletAddress(
  data: ExportDataset,
  walletId: string | null | undefined,
): string {
  if (!walletId) return "";
  const w = data.wallets.find((row) => row.id === walletId);
  return w?.address ?? "";
}

function subjectOf(data: ExportDataset, id: string | null | undefined) {
  if (!id) return undefined;
  return data.subjects.find((s) => s.id === id);
}

function buyerSeller(data: ExportDataset, t: ExportDataset["transactions"][0]) {
  const primary = subjectOf(data, t.primarySubjectId);
  const counterparty = subjectOf(data, t.counterpartySubjectId);
  // Buy: customer is buyer; sell: customer is seller.
  if (t.direction === "sell") {
    return {
      buyerId: counterparty?.id ?? "",
      sellerId: primary?.id ?? "",
      buyerName: counterparty?.displayName ?? "",
      sellerName: primary?.displayName ?? t.primarySubjectName ?? "",
      buyerDob: counterparty?.dob ?? "",
      sellerDob: primary?.dob ?? "",
    };
  }
  return {
    buyerId: primary?.id ?? "",
    sellerId: counterparty?.id ?? "",
    buyerName: primary?.displayName ?? t.primarySubjectName ?? "",
    sellerName: counterparty?.displayName ?? "",
    buyerDob: primary?.dob ?? "",
    sellerDob: counterparty?.dob ?? "",
  };
}

export function micaRtsOrderRows(
  data: ExportDataset,
): Record<string, unknown>[] {
  return data.orders.map((o) => ({
    recordNumber: o.localNo,
    orderId: o.id,
    clientId: o.subjectId,
    side: o.side,
    tradingDateTime: utcMs(o.openedAt),
    asset: o.asset,
    qty: o.qty,
    price: o.quotedRate ?? "",
    priceCurrency: o.quoteCcy,
    status: o.status,
    network: o.network ?? "",
    closedAt: o.closedAt ? utcMs(o.closedAt) : "",
    fulfilmentTxId: o.fulfilmentTxId ?? "",
  }));
}

export function micaRtsTransactionRows(
  data: ExportDataset,
): Record<string, unknown>[] {
  return data.transactions.map((t) => {
    const parties = buyerSeller(data, t);
    return {
      transactionStatus: t.status,
      recordNumber: t.localNo,
      transactionId: t.id,
      ...parties,
      tradingDateTime: t.occurredAtUtc,
      tradingCapacity: t.kind,
      quantity: t.qty,
      price: t.price ?? "",
      priceCurrency: t.quoteCcy,
      asset: t.asset,
      assetFullName: t.asset,
      assetClassification: t.kind,
      direction: t.direction,
      notional: t.notionalQuote ?? "",
      venue: t.venue ?? "",
    };
  });
}

export function micaRtsOnChainRows(
  data: ExportDataset,
): Record<string, unknown>[] {
  return data.transactions
    .filter((t) => t.onChain || t.txRef || t.fromWalletId || t.toWalletId)
    .map((t) => ({
      transactionHash: t.txid || t.txRef || "",
      recordNumber: t.localNo,
      transactionId: t.id,
      fromAddress: walletAddress(data, t.fromWalletId),
      toAddress: walletAddress(data, t.toWalletId),
      timestamp: t.occurredAtUtc,
      networkFee: t.fee ?? "",
      networkFeeCurrency: t.feeAsset ?? t.feeCcy ?? "",
      currency: t.asset,
      network: t.network ?? "",
      onChain: t.onChain ? "true" : "false",
    }));
}

/** Append MiCA RTS provenance notes under the Manifest DOCUMENT CONTROL block. */
export function appendMicaRtsManifestNotes(
  manifest: ExcelJS.Worksheet,
  startRow: number,
): number {
  const notes: [string, string][] = [
    ["export_profile", "mica_rts"],
    ["mica_rts_disclaimer", MICA_RTS_DISCLAIMER],
    ["mica_rts_table2", MICA_RTS_TABLE2_NOTE],
    ["mica_rts_table3", MICA_RTS_TABLE3_NOTE],
    ["mica_rts_table4", MICA_RTS_TABLE4_NOTE],
    ["timestamp_format", "UTC ISO 8601 with milliseconds"],
  ];
  let row = startRow;
  for (const [key, value] of notes) {
    manifest.getCell(row, 1).value = key.toUpperCase();
    manifest.getCell(row, 2).value = value;
    row += 1;
  }
  return row;
}
