import { existsSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { packExportProfile, packLabel } from "../schema/pack.ts";
import { ensureDir } from "../vault/fs.ts";
import type { Vault } from "../vault/vault.ts";
import { BRAND_DIR } from "./assets.ts";
import {
  appendMicaRtsManifestNotes,
  buildMicaRts,
  MICA_RTS_DISCLAIMER,
  MICA_RTS_ONCHAIN_COLUMNS,
  MICA_RTS_ORDERS_COLUMNS,
  MICA_RTS_TX_COLUMNS,
} from "./mica-rts.ts";
import {
  collect,
  exportScopeSchema,
  stamp,
  type ResolvedExportScope,
} from "./scope.ts";

/** Warm paper palette matching the gold Open Dram mark (ARGB for ExcelJS). */
const INK = "FF1C1917";
const MUTED = "FF78716C";
const GOLD = "FFB98A1D";
const PAPER = "FFFAF7F0";
const LINE = "FFE8E2D6";
const HEADER_FG = "FFF7F3EA";
const MONO = "Consolas";

export interface ExportResult {
  path: string;
  rows: {
    subjects: number;
    wallets: number;
    transactions: number;
    links: number;
  };
}

/**
 * Sheets: Manifest (CBA provenance, §14), Subjects, Wallets, Transactions,
 * Links, KYT (risk factors), Risk (assessments) and Orders (client pre-orders). Money stays as text; minor units are integer strings.
 */
export async function exportXlsx(
  vault: Vault,
  rawScope: unknown,
): Promise<ExportResult> {
  const scope: ResolvedExportScope = exportScopeSchema.parse(rawScope ?? {});
  const data = collect(vault, scope);
  const pack = vault.state.pack;
  const profile = packExportProfile(pack);
  const cbaProfile = profile === "cba";
  const mica = profile === "mica_rts" ? buildMicaRts(vault, data) : null;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Open Dram";
  wb.created = new Date();
  wb.title = `${data.org.displayName} — Ledger export`;
  wb.subject = cbaProfile
    ? "CASP ledger export (CBA §14 manifest included)"
    : mica
      ? `CASP ledger export (MiCA RTS best-effort, incomplete where the Manifest lists gaps) — ${MICA_RTS_DISCLAIMER}`
      : "CASP ledger export";

  const locale = vault.config.locale;
  const rateNumHeader = cbaProfile ? "cbaRateNum" : "rateNum";
  const rateDateHeader = cbaProfile ? "cbaRateDate" : "rateDate";
  const headerFor = (key: string): string => {
    const label = packLabel(pack, key, locale);
    return label === key ? key : label;
  };
  const cellFor = (row: Record<string, unknown>, key: string): unknown => {
    if (key in row) {
      const v = row[key];
      if (key === "screening" && v && typeof v === "object")
        return (v as { result?: unknown }).result ?? "";
      if (key === "subjectNames" || key === "subjects")
        return Array.isArray(v) ? (v as unknown[]).join("; ") : (v ?? "");
      return (v as unknown) ?? "";
    }
    if (key.startsWith("extras.")) {
      const extras = row.extras as Record<string, unknown> | undefined;
      return extras?.[key.slice("extras.".length)] ?? "";
    }
    return "";
  };
  /**
   * §14 columns every CBA-facing sheet must carry, appended even when a pack
   * (a custom one, say) leaves them out. Packs may add or reorder, never remove these.
   */
  const CBA_REQUIRED: Record<
    "subject" | "tx" | "wallet",
    { key: string; width: number }[]
  > = {
    subject: [
      { key: "kindCba", width: 12 },
      { key: "statusCba", width: 12 },
      { key: "kycStatusCba", width: 14 },
      { key: "residencyIso3", width: 12 },
      { key: "nationalityIso3", width: 12 },
      { key: "docCountryIso3", width: 12 },
    ],
    tx: [
      { key: "occurredAtUtc", width: 26 },
      { key: "statusCba", width: 12 },
      { key: "directionCba", width: 12 },
      { key: "amountMinor", width: 18 },
      { key: "assetDecimals", width: 10 },
      { key: "feeMinor", width: 14 },
      { key: "feeAsset", width: 10 },
      { key: "providedAsset", width: 12 },
      { key: "providedAmountMinor", width: 18 },
      { key: "providedRail", width: 14 },
      { key: "feeType", width: 12 },
      { key: "feeAmountMinor", width: 16 },
      { key: "vatAmountMinor", width: 14 },
      { key: "txid", width: 30 },
    ],
    wallet: [{ key: "chainCaip2", width: 40 }],
  };
  const buildColumns = (
    packKeys: string[] | undefined,
    fallback: { header: string; key: string; width: number }[],
    entity: "subject" | "tx" | "wallet",
  ): { header: string; key: string; width: number }[] => {
    const byKey = new Map(fallback.map((c) => [c.key, c]));
    const base =
      packKeys && packKeys.length > 0
        ? packKeys.map(
            (k) => byKey.get(k) ?? { header: headerFor(k), key: k, width: 20 },
          )
        : fallback.map((c) => ({ ...c, header: headerFor(c.key) }));
    const covered = new Set(base.map((c) => c.key));
    for (const cf of pack.customFields ?? []) {
      if (cf.entity !== entity) continue;
      const colKey = `extras.${cf.key}`;
      if (covered.has(colKey) || covered.has(cf.key)) continue;
      const label =
        cf.label[locale] ?? cf.label.en ?? cf.label.hy ?? cf.label.ru ?? cf.key;
      base.push({ header: label, key: colKey, width: 20 });
      covered.add(colKey);
    }
    if (cbaProfile) {
      for (const req of CBA_REQUIRED[entity]) {
        if (covered.has(req.key)) continue;
        base.push({
          header: headerFor(req.key),
          key: req.key,
          width: req.width,
        });
        covered.add(req.key);
      }
    }
    return base;
  };
  const rowFor = (
    row: Record<string, unknown>,
    cols: { key: string }[],
  ): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    for (const c of cols) out[c.key] = cellFor(row, c.key);
    return out;
  };

  const subjectFallback = [
    { header: "localNo", key: "localNo", width: 8 },
    { header: "id", key: "id", width: 34 },
    { header: "kind", key: "kind", width: 14 },
    { header: "status", key: "status", width: 10 },
    { header: "displayName", key: "displayName", width: 28 },
    { header: "legalName", key: "legalName", width: 24 },
    { header: "firstName", key: "firstName", width: 14 },
    { header: "lastName", key: "lastName", width: 14 },
    { header: "patronymic", key: "patronymic", width: 14 },
    { header: "dob", key: "dob", width: 12 },
    { header: "nationality", key: "nationality", width: 8 },
    { header: "residency", key: "residency", width: 8 },
    { header: "docType", key: "docType", width: 12 },
    { header: "docNumber", key: "docNumber", width: 16 },
    { header: "docCountry", key: "docCountry", width: 8 },
    { header: "docExpires", key: "docExpires", width: 12 },
    { header: "email", key: "email", width: 24 },
    { header: "phone", key: "phone", width: 16 },
    { header: "address", key: "address", width: 30 },
    { header: "taxId", key: "taxId", width: 12 },
    { header: "risk", key: "risk", width: 10 },
    { header: "kycLevel", key: "kycLevel", width: 10 },
    { header: "kycStatus", key: "kycStatus", width: 10 },
    { header: "verifiedAt", key: "verifiedAt", width: 26 },
    { header: "expiresAt", key: "expiresAt", width: 12 },
    { header: "files", key: "fileCount", width: 6 },
    { header: "wallets", key: "walletCount", width: 8 },
    { header: "transactions", key: "txCount", width: 12 },
    { header: "createdAt", key: "createdAt", width: 26 },
  ];
  const walletFallback = [
    { header: "localNo", key: "localNo", width: 8 },
    { header: "id", key: "id", width: 34 },
    { header: "chain", key: "chain", width: 10 },
    { header: "network", key: "network", width: 10 },
    { header: "address", key: "address", width: 48 },
    { header: "addressType", key: "addressType", width: 14 },
    { header: "label", key: "label", width: 24 },
    { header: "status", key: "status", width: 8 },
    { header: "risk", key: "risk", width: 8 },
    { header: "screening", key: "screening", width: 12 },
    { header: "subjects", key: "subjectNames", width: 30 },
    { header: "transactions", key: "txCount", width: 12 },
    { header: "createdAt", key: "createdAt", width: 26 },
  ];
  const txFallback = [
    { header: "localNo", key: "localNo", width: 8 },
    { header: "id", key: "id", width: 34 },
    { header: "status", key: "status", width: 10 },
    { header: "bookedAt", key: "bookedAt", width: 26 },
    { header: "direction", key: "direction", width: 12 },
    { header: "kind", key: "kind", width: 10 },
    { header: "asset", key: "asset", width: 8 },
    { header: "qty", key: "qty", width: 16 },
    { header: "assetOut", key: "assetOut", width: 8 },
    { header: "qtyOut", key: "qtyOut", width: 16 },
    { header: "price", key: "price", width: 14 },
    { header: "quoteCcy", key: "quoteCcy", width: 8 },
    { header: "notionalQuote", key: "notionalQuote", width: 16 },
    { header: "fee", key: "fee", width: 10 },
    { header: "feeCcy", key: "feeCcy", width: 8 },
    { header: "feeAsset", key: "feeAsset", width: 10 },
    { header: "feeType", key: "feeType", width: 12 },
    { header: "feeAmountMinor", key: "feeAmountMinor", width: 16 },
    { header: "feeDecimals", key: "feeDecimals", width: 10 },
    { header: "feeSide", key: "feeSide", width: 18 },
    { header: "vatApplicable", key: "vatApplicable", width: 12 },
    { header: "vatRateBps", key: "vatRateBps", width: 12 },
    { header: "vatAmountMinor", key: "vatAmountMinor", width: 14 },
    { header: "providedAsset", key: "providedAsset", width: 12 },
    { header: "providedAmountMinor", key: "providedAmountMinor", width: 18 },
    { header: "providedDecimals", key: "providedDecimals", width: 12 },
    { header: "providedRail", key: "providedRail", width: 14 },
    { header: "providedRailRef", key: "providedRailRef", width: 16 },
    { header: "disbursedAsset", key: "disbursedAsset", width: 14 },
    { header: "disbursedAmountMinor", key: "disbursedAmountMinor", width: 18 },
    { header: "disbursedRail", key: "disbursedRail", width: 14 },
    { header: "fxRateNum", key: "fxRateNum", width: 14 },
    { header: "fxSource", key: "fxSource", width: 12 },
    { header: "network", key: "network", width: 12 },
    { header: rateNumHeader, key: "calcRateNum", width: 12 },
    { header: rateDateHeader, key: "calcRateDate", width: 12 },
    { header: "txRateNum", key: "txRateNum", width: 12 },
    { header: "sourceOfFunds", key: "sourceOfFunds", width: 14 },
    { header: "settlement", key: "settlement", width: 10 },
    { header: "venue", key: "venue", width: 10 },
    { header: "onChain", key: "onChain", width: 8 },
    { header: "txRef", key: "txRef", width: 30 },
    { header: "primarySubjectId", key: "primarySubjectId", width: 34 },
    { header: "primarySubject", key: "primarySubjectName", width: 24 },
    {
      header: "counterpartySubjectId",
      key: "counterpartySubjectId",
      width: 34,
    },
    { header: "fromWalletId", key: "fromWalletId", width: 34 },
    { header: "toWalletId", key: "toWalletId", width: 34 },
    { header: "replacesId", key: "replacesId", width: 34 },
    { header: "note", key: "note", width: 40 },
    { header: "hash", key: "hash", width: 72 },
  ];

  const m = data.manifest;
  const manifest = wb.addWorksheet("Manifest");
  manifest.properties.tabColor = { argb: GOLD };
  manifest.views = [{ showGridLines: false }];
  manifest.getColumn(1).width = 24;
  manifest.getColumn(2).width = 92;
  const logo = path.join(BRAND_DIR, "opendram-icon.png");
  if (existsSync(logo)) {
    const img = wb.addImage({ filename: logo, extension: "png" });
    manifest.addImage(img, {
      tl: { col: 0, row: 0 },
      ext: { width: 56, height: 56 },
    });
  }
  const titleCell = manifest.getCell("B2");
  titleCell.value = "Open Dram — Ledger export";
  titleCell.font = { bold: true, size: 15, color: { argb: INK } };
  const orgCell = manifest.getCell("B3");
  orgCell.value = `${m.orgDisplayName} · ${m.orgLegalName}`;
  orgCell.font = { size: 9, color: { argb: MUTED } };
  const sectionCell = manifest.getCell("A5");
  sectionCell.value = "DOCUMENT CONTROL";
  sectionCell.font = { bold: true, size: 8, color: { argb: GOLD } };
  sectionCell.border = { bottom: { style: "thin", color: { argb: GOLD } } };
  manifest.getCell("B5").border = {
    bottom: { style: "thin", color: { argb: GOLD } },
  };
  const manifestRows: [string, string | number | boolean][] = [
    ["casp_id", m.caspId],
    ["org_display_name", m.orgDisplayName],
    ["org_legal_name", m.orgLegalName],
    ["generated_at", m.generatedAtUtc],
    ["entry_seq_from", m.entrySeqFrom],
    ["entry_seq_to", m.entrySeqTo],
    ["head_hash", m.headHash],
    ["scope_from", m.scopeFrom ?? ""],
    ["scope_to", m.scopeTo ?? ""],
    ["scope_subject_id", m.scopeSubjectId ?? ""],
    ["scope_tx_ids", m.scopeTxIds?.join(", ") ?? ""],
    ["include_seed", m.includeSeed],
    ["pack_id", m.packId],
    ["pack_version", m.packVersion],
    ["vault_format", m.vaultFormat],
    ["schema_version", m.schemaVersion],
    ["rows_subjects", m.rowCounts.subjects],
    ["rows_wallets", m.rowCounts.wallets],
    ["rows_transactions", m.rowCounts.transactions],
    ["rows_links", m.rowCounts.links],
  ];
  let manifestNextRow = 6;
  manifestRows.forEach(([key, value], i) => {
    const r = 6 + i;
    manifestNextRow = r + 1;
    const kc = manifest.getCell(r, 1);
    kc.value = key.toUpperCase();
    kc.font = { size: 8, color: { argb: MUTED } };
    kc.alignment = { vertical: "middle" };
    const vc = manifest.getCell(r, 2);
    vc.value = value;
    vc.font =
      key === "head_hash" || key === "casp_id"
        ? { name: MONO, size: 9, color: { argb: INK } }
        : { size: 10, color: { argb: INK } };
    vc.alignment = { vertical: "middle" };
    const border = {
      bottom: { style: "hair" as const, color: { argb: LINE } },
    };
    kc.border = border;
    vc.border = border;
    manifest.getRow(r).height = 17;
  });
  if (mica) appendMicaRtsManifestNotes(manifest, manifestNextRow, mica.notes);

  const subjects = wb.addWorksheet("Subjects");
  const subjectCols = buildColumns(
    pack.exports?.xlsx?.subjects,
    subjectFallback,
    "subject",
  );
  subjects.columns = subjectCols;
  for (const s of data.subjects)
    subjects.addRow(
      rowFor(s as unknown as Record<string, unknown>, subjectCols),
    );

  const wallets = wb.addWorksheet("Wallets");
  const walletCols = buildColumns(
    pack.exports?.xlsx?.wallets,
    walletFallback,
    "wallet",
  );
  wallets.columns = walletCols;
  for (const w of data.wallets)
    wallets.addRow(
      rowFor(
        {
          ...(w as unknown as Record<string, unknown>),
          screening: (w as unknown as { screening: { result: string } })
            .screening.result,
          subjectNames: (
            w as unknown as { subjectNames: string[] }
          ).subjectNames.join("; "),
        },
        walletCols,
      ),
    );

  const txs = wb.addWorksheet("Transactions");
  const txCols = mica
    ? MICA_RTS_TX_COLUMNS
    : buildColumns(pack.exports?.xlsx?.transactions, txFallback, "tx");
  txs.columns = txCols;
  if (mica) {
    for (const row of mica.transactions) txs.addRow(row);
  } else {
    for (const t of data.transactions)
      txs.addRow(rowFor(t as unknown as Record<string, unknown>, txCols));
  }

  const links = wb.addWorksheet("Links");
  links.columns = [
    { header: "table", key: "table", width: 22 },
    { header: "id", key: "id", width: 34 },
    { header: "subjectId", key: "subjectId", width: 34 },
    { header: "walletId", key: "walletId", width: 34 },
    { header: "txId", key: "txId", width: 34 },
    { header: "role", key: "role", width: 16 },
    { header: "side", key: "side", width: 8 },
    { header: "shared", key: "shared", width: 8 },
    { header: "from", key: "from", width: 12 },
    { header: "to", key: "to", width: 12 },
  ];
  for (const l of data.subjectWallets)
    links.addRow({ table: "subject-wallets", ...l });
  for (const l of data.subjectTxs)
    links.addRow({ table: "subject-transactions", ...l });
  for (const l of data.walletTxs)
    links.addRow({ table: "wallet-transactions", ...l });

  const kyt = wb.addWorksheet("KYT");
  kyt.columns = [
    { header: "txId", key: "txId", width: 34 },
    { header: "severity", key: "severity", width: 10 },
    { header: "factor", key: "factor", width: 40 },
    { header: "category", key: "category", width: 14 },
    { header: "score", key: "score", width: 8 },
    { header: "decision", key: "decision", width: 10 },
    { header: "source", key: "source", width: 10 },
    { header: "ruleId", key: "ruleId", width: 16 },
    { header: "providerRef", key: "providerRef", width: 22 },
    { header: "note", key: "note", width: 40 },
    { header: "actor", key: "actor", width: 14 },
    { header: "at", key: "at", width: 26 },
    { header: "id", key: "id", width: 34 },
  ];
  for (const e of data.kyt) kyt.addRow(e);

  const risk = wb.addWorksheet("Risk");
  risk.columns = [
    { header: "targetKind", key: "targetKind", width: 10 },
    { header: "targetId", key: "targetId", width: 34 },
    { header: "form", key: "formName", width: 30 },
    { header: "formVersion", key: "formVersion", width: 10 },
    { header: "score", key: "score", width: 8 },
    { header: "level", key: "level", width: 12 },
    { header: "breakdown", key: "breakdownText", width: 60 },
    { header: "note", key: "note", width: 40 },
    { header: "actor", key: "actor", width: 14 },
    { header: "at", key: "at", width: 26 },
    { header: "id", key: "id", width: 34 },
  ];
  for (const a of data.riskAssessments)
    risk.addRow({
      ...a,
      breakdownText: a.breakdown
        .map((b) => `${b.label}: ${b.weight}`)
        .join("; "),
    });

  const orders = wb.addWorksheet("Orders");
  if (mica) {
    orders.columns = MICA_RTS_ORDERS_COLUMNS;
    for (const row of mica.orders) orders.addRow(row);
  } else {
    orders.columns = [
      { header: "#", key: "localNo", width: 6 },
      { header: "id", key: "id", width: 34 },
      { header: "subjectId", key: "subjectId", width: 34 },
      { header: "side", key: "side", width: 6 },
      { header: "asset", key: "asset", width: 8 },
      { header: "network", key: "network", width: 10 },
      { header: "qty", key: "qty", width: 14 },
      { header: "quoteCcy", key: "quoteCcy", width: 8 },
      { header: "quotedRate", key: "quotedRate", width: 12 },
      { header: rateNumHeader, key: "calcRateNum", width: 12 },
      { header: "status", key: "status", width: 11 },
      { header: "sourcingTxIds", key: "sourcingText", width: 40 },
      { header: "fulfilmentTxId", key: "fulfilmentTxId", width: 34 },
      { header: "openedAt", key: "openedAt", width: 26 },
      { header: "closedAt", key: "closedAt", width: 26 },
    ];
    for (const o of data.orders)
      orders.addRow({ ...o, sourcingText: o.sourcingTxIds.join(", ") });
  }

  let onChain: ExcelJS.Worksheet | undefined;
  if (mica) {
    onChain = wb.addWorksheet("On-chain");
    onChain.columns = MICA_RTS_ONCHAIN_COLUMNS;
    for (const row of mica.onChain) onChain.addRow(row);
  }

  const MONEY = new Set([
    "qty",
    "qtyOut",
    "price",
    "notionalQuote",
    "fee",
    "amountMinor",
    "feeMinor",
    "feeAmountMinor",
    "providedAmountMinor",
    "disbursedAmountMinor",
    "vatAmountMinor",
  ]);
  const MICA_AMOUNTS = new Set([
    "price",
    "quantity",
    "initialQuantity",
    "remainingQuantity",
    "tradedQuantity",
    "internalQuantity",
  ]);
  const MICA_MONO = new Set([
    "clientIdentificationCode",
    "buyerIdentificationCode",
    "sellerIdentificationCode",
    "orderIdentificationCode",
    "transactionRecordNumber",
    "complexTradeComponentId",
    "transactionHash",
    "walletAddresses",
    "from",
    "to",
    "internalClientId",
    "internalOrderId",
    "internalFulfilmentTxId",
    "internalBuyer",
    "internalSeller",
    "internalTransactionId",
    "internalCancelledById",
    "internalReference",
  ]);
  styleDataSheet(subjects, {
    rightKeys: new Set(["localNo"]),
    monoKeys: new Set(["id"]),
  });
  styleDataSheet(wallets, {
    rightKeys: new Set(["localNo"]),
    monoKeys: new Set(["id", "address"]),
  });
  styleDataSheet(txs, {
    textKeys: mica ? MICA_AMOUNTS : MONEY,
    rightKeys: mica
      ? MICA_AMOUNTS
      : new Set([...MONEY, "assetDecimals", "localNo"]),
    monoKeys: new Set([
      "id",
      "primarySubjectId",
      "counterpartySubjectId",
      "fromWalletId",
      "toWalletId",
      "txRef",
      "txid",
      "hash",
      ...MICA_MONO,
    ]),
  });
  styleDataSheet(links, {
    monoKeys: new Set(["id", "subjectId", "walletId", "txId"]),
  });
  styleDataSheet(kyt, { monoKeys: new Set(["id", "txId", "providerRef"]) });
  styleDataSheet(risk, { monoKeys: new Set(["id", "targetId"]) });
  styleDataSheet(orders, {
    textKeys: new Set(["qty", "quotedRate", "calcRateNum", ...MICA_AMOUNTS]),
    rightKeys: new Set([
      "localNo",
      "qty",
      "quotedRate",
      "calcRateNum",
      ...MICA_AMOUNTS,
    ]),
    monoKeys: new Set([
      "id",
      "subjectId",
      "fulfilmentTxId",
      "sourcingText",
      ...MICA_MONO,
    ]),
  });
  if (onChain) {
    styleDataSheet(onChain, {
      textKeys: MICA_AMOUNTS,
      rightKeys: MICA_AMOUNTS,
      monoKeys: MICA_MONO,
    });
  }

  await ensureDir(vault.paths.exportsDir);
  const file = path.join(
    vault.paths.exportsDir,
    `open-dram-${stamp(data.generatedAt)}.xlsx`,
  );
  await wb.xlsx.writeFile(file);
  await vault.audit("export.xlsx", "vault", vault.config.vaultId, {
    file: path.basename(file),
    transactions: data.transactions.length,
  });
  return {
    path: file,
    rows: {
      subjects: data.subjects.length,
      wallets: data.wallets.length,
      transactions: data.transactions.length,
      links:
        data.subjectWallets.length +
        data.subjectTxs.length +
        data.walletTxs.length,
    },
  };
}

/**
 * Document-grade dressing for a data sheet: ink header with warm-white caps
 * and a gold underline, zebra rows, hairline rules, frozen top row, filter on.
 * Money stays text ("@"), ids/hashes go monospace, numerics right-align.
 */
function styleDataSheet(
  ws: ExcelJS.Worksheet,
  opts: {
    textKeys?: Set<string>;
    rightKeys?: Set<string>;
    monoKeys?: Set<string>;
  },
): void {
  const keys = ws.columns.map((c) => c.key ?? "");
  ws.properties.tabColor = { argb: GOLD };
  ws.views = [{ state: "frozen", ySplit: 1, showGridLines: false }];
  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: Math.max(1, keys.length) },
  };
  const head = ws.getRow(1);
  head.height = 22;
  for (let c = 1; c <= keys.length; c++) {
    const cell = head.getCell(c);
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: INK },
    };
    cell.font = { bold: true, size: 9, color: { argb: HEADER_FG } };
    cell.alignment = { vertical: "middle", indent: 1 };
    cell.border = { bottom: { style: "thin", color: { argb: GOLD } } };
  }
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    row.height = 18;
    const zebra = r % 2 === 1;
    for (let c = 1; c <= keys.length; c++) {
      const cell = row.getCell(c);
      const key = keys[c - 1]!;
      if (zebra)
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: PAPER },
        };
      cell.border = { bottom: { style: "hair", color: { argb: LINE } } };
      if (opts.textKeys?.has(key)) cell.numFmt = "@";
      if (opts.monoKeys?.has(key))
        cell.font = { name: MONO, size: 9, color: { argb: INK } };
      cell.alignment = {
        vertical: "middle",
        indent: 1,
        ...(opts.rightKeys?.has(key) ? { horizontal: "right" as const } : {}),
      };
    }
  }
}
