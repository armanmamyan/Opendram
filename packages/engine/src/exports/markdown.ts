import path from "node:path";
import { packExportProfile, packRegulatorJsonName } from "../schema/pack.ts";
import { ensureDir, writeAtomic } from "../vault/fs.ts";
import type { Vault } from "../vault/vault.ts";
import { buildCbaExportObject } from "./cba.ts";
import { MICA_RTS_DISCLAIMER } from "./mica-rts.ts";
import {
  collect,
  exportScopeSchema,
  stamp,
  type ResolvedExportScope,
} from "./scope.ts";
import type { ExportResult } from "./xlsx.ts";

/** A folder with one Markdown file per table; readable by humans and agents. */
export async function exportMarkdown(
  vault: Vault,
  rawScope: unknown,
): Promise<ExportResult> {
  const scope: ResolvedExportScope = exportScopeSchema.parse(rawScope ?? {});
  const data = collect(vault, scope);
  const profile = packExportProfile(vault.state.pack);
  const jsonName = packRegulatorJsonName(vault.state.pack);
  const dir = path.join(
    vault.paths.exportsDir,
    `casp-vault-${stamp(data.generatedAt)}-md`,
  );
  await ensureDir(dir);

  const header = `# ${data.org.displayName}\n\nGenerated ${data.generatedAtUtc}. Scope: ${scope.from ?? "…"} → ${scope.to ?? "…"}${scope.subjectId ? ` · subject ${scope.subjectId}` : ""}.\n\n`;

  const m = data.manifest;
  const manifestTitle =
    profile === "cba"
      ? "CBA manifest (CASP_LEDGER_DIRECTIONAL §14)"
      : profile === "mica_rts"
        ? "Ledger manifest (MiCA RTS best-effort export)"
        : "Ledger manifest";
  const micaNote =
    profile === "mica_rts"
      ? `\n> ${MICA_RTS_DISCLAIMER}\n\nXLSX Orders / Transactions / On-chain sheets map to Delegated Regulation (EU) 2025/1140 Annex Tables 2 / 3 / 4 with UTC ISO 8601 timestamps.\n\n`
      : "";
  await writeAtomic(
    path.join(dir, "README.md"),
    header +
      micaNote +
      `${manifestTitle}:\n\n` +
      `| Key | Value |\n|---|---|\n` +
      `| casp_id | ${m.caspId} |\n` +
      `| org_legal_name | ${m.orgLegalName} |\n` +
      `| generated_at | ${m.generatedAtUtc} |\n` +
      `| entry_seq_from | ${m.entrySeqFrom} |\n` +
      `| entry_seq_to | ${m.entrySeqTo} |\n` +
      `| head_hash | ${m.headHash} |\n` +
      `| include_seed | ${m.includeSeed} |\n` +
      `| pack | ${m.packId} v${m.packVersion} |\n\n` +
      `| Table | Rows |\n|---|---|\n| Subjects | ${data.subjects.length} |\n| Wallets | ${data.wallets.length} |\n| Transactions | ${data.transactions.length} |\n| Links | ${data.subjectWallets.length + data.subjectTxs.length + data.walletTxs.length} |\n\n` +
      `Machine-readable form: [${jsonName}](${jsonName}).\n`,
  );

  await writeAtomic(
    path.join(dir, jsonName),
    JSON.stringify(buildCbaExportObject(data, { profile }), null, 2) + "\n",
  );

  await writeAtomic(
    path.join(dir, "subjects.md"),
    header +
      table(
        [
          "#",
          "id",
          "kind",
          "kindCba",
          "status",
          "statusCba",
          "displayName",
          "legalName",
          "dob",
          "nationality",
          "nationalityIso3",
          "residencyIso3",
          "docType",
          "docNumber",
          "docCountryIso3",
          "risk",
          "kycLevel",
          "kycStatus",
          "kycStatusCba",
          "wallets",
          "txs",
        ],
        data.subjects.map((s) => [
          s.localNo,
          s.id,
          s.kind,
          s.kindCba,
          s.status,
          s.statusCba,
          s.displayName,
          s.legalName,
          s.dob ?? "",
          s.nationality,
          s.nationalityIso3,
          s.residencyIso3,
          s.docType,
          s.docNumber,
          s.docCountryIso3,
          s.risk,
          s.kycLevel,
          s.kycStatus,
          s.kycStatusCba,
          s.walletCount,
          s.txCount,
        ]),
      ),
  );
  await writeAtomic(
    path.join(dir, "wallets.md"),
    header +
      table(
        [
          "#",
          "id",
          "chain",
          "chainCaip2",
          "address",
          "label",
          "status",
          "risk",
          "screening",
          "subjects",
          "txs",
        ],
        data.wallets.map((w) => [
          w.localNo,
          w.id,
          w.chain,
          w.chainCaip2,
          `\`${w.address}\``,
          w.label,
          w.status,
          w.risk,
          w.screening.result,
          w.subjectNames.join("; "),
          w.txCount,
        ]),
      ),
  );
  await writeAtomic(
    path.join(dir, "transactions.md"),
    header +
      table(
        [
          "#",
          "id",
          "status",
          "statusCba",
          "occurredAtUtc",
          "direction",
          "directionCba",
          "kind",
          "asset",
          "qty",
          "amountMinor",
          "decimals",
          "price",
          "ccy",
          "notional",
          "network",
          profile === "cba" ? "cba_rate" : "ref_rate",
          "tx_rate",
          "settlement",
          "fee_minor",
          "fee_asset",
          "fee_type",
          "fee_amount_minor",
          "vat_amount_minor",
          "provided_asset",
          "provided_amount_minor",
          "provided_rail",
          "subject",
          "from",
          "to",
          "txid",
          "note",
        ],
        data.transactions.map((t) => [
          t.localNo,
          t.id,
          t.status,
          t.statusCba,
          t.occurredAtUtc,
          t.direction,
          t.directionCba,
          t.kind,
          t.asset,
          t.qty,
          t.amountMinor ?? "",
          t.assetDecimals ?? "",
          t.price ?? "",
          t.quoteCcy,
          t.notionalQuote ?? "",
          t.network ?? "",
          t.calcRateNum ?? "",
          t.txRateNum ?? "",
          t.settlement,
          t.feeMinor ?? "",
          t.feeAsset ?? "",
          t.feeType ?? "",
          t.feeAmountMinor ?? "",
          t.vatAmountMinor ?? "",
          t.providedAsset ?? "",
          t.providedAmountMinor ?? "",
          t.providedRail ?? "",
          t.primarySubjectName ?? "",
          t.fromWalletLabel ?? "",
          t.toWalletLabel ?? "",
          t.txid,
          t.note.replace(/\n/g, " "),
        ]),
      ),
  );
  await writeAtomic(
    path.join(dir, "links.md"),
    header +
      "## subject-wallets\n\n" +
      table(
        ["id", "subjectId", "walletId", "role", "shared", "from", "to"],
        data.subjectWallets.map((l) => [
          l.id,
          l.subjectId,
          l.walletId,
          l.role,
          l.shared,
          l.from ?? "",
          l.to ?? "",
        ]),
      ) +
      "\n## subject-transactions\n\n" +
      table(
        ["id", "subjectId", "txId", "role"],
        data.subjectTxs.map((l) => [l.id, l.subjectId, l.txId, l.role]),
      ) +
      "\n## wallet-transactions\n\n" +
      table(
        ["id", "walletId", "txId", "side"],
        data.walletTxs.map((l) => [l.id, l.walletId, l.txId, l.side]),
      ),
  );

  await writeAtomic(
    path.join(dir, "risk.md"),
    header +
      "## KYT risk factors\n\n" +
      table(
        [
          "txId",
          "severity",
          "factor",
          "category",
          "score",
          "decision",
          "source",
          "note",
          "at",
        ],
        data.kyt.map((e) => [
          e.txId,
          e.severity,
          e.factor,
          e.category,
          e.score,
          e.decision ?? "",
          e.source,
          e.note.replace(/\n/g, " "),
          e.at,
        ]),
      ) +
      "\n## Risk assessments\n\n" +
      table(
        [
          "target",
          "form",
          "version",
          "score",
          "level",
          "breakdown",
          "note",
          "at",
        ],
        data.riskAssessments.map((a) => [
          `${a.targetKind}:${a.targetId}`,
          a.formName,
          a.formVersion,
          a.score,
          a.level,
          a.breakdown.map((b) => `${b.label}: ${b.weight}`).join("; "),
          a.note.replace(/\n/g, " "),
          a.at,
        ]),
      ),
  );

  await vault.audit("export.md", "vault", vault.config.vaultId, {
    dir: path.basename(dir),
    transactions: data.transactions.length,
  });
  return {
    path: dir,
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

function table(
  headers: string[],
  rows: (string | number | boolean | null)[][],
): string {
  const esc = (v: string | number | boolean | null) =>
    String(v ?? "").replace(/\|/g, "\\|");
  const lines = [
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
  ];
  for (const r of rows) lines.push(`| ${r.map(esc).join(" | ")} |`);
  return lines.join("\n") + "\n";
}
