import { createWriteStream, existsSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { packExportProfile } from "../schema/pack.ts";
import { ensureDir } from "../vault/fs.ts";
import type { Vault } from "../vault/vault.ts";
import { BRAND_DIR, FONT_DIR } from "./assets.ts";
import {
  collect,
  exportScopeSchema,
  stamp,
  type ExportSubject,
  type ExportTx,
  type ExportWallet,
  type ResolvedExportScope,
} from "./scope.ts";
import type { ExportResult } from "./xlsx.ts";
import type { KytEntry, RiskAssessment } from "../schema/index.ts";
import {
  columnLabel,
  exportCopy,
  exportEnum,
  fill,
  type ExportCopy,
} from "./copy.ts";

const LATIN = "NotoSans";
const LATIN_BOLD = "NotoSans-Bold";
const ARMENIAN = "NotoSansArmenian";
const ARMENIAN_BOLD = "NotoSansArmenian-Bold";

/** Warm paper palette matching the gold Open Dram mark. */
export const INK = "#1C1917";
export const MUTED = "#78716C";
const FAINT = "#A8A29E";
export const GOLD = "#B98A1D";
export const PAPER = "#FAF7F0";
export const LINE = "#E8E2D6";
const HEADER_FG = "#F7F3EA";

export const MARGIN = 44;
const ROW_H = 14;

export interface PdfColumn<Row> {
  label: string;
  w: number;
  align?: "right";
  value: (row: Row) => unknown;
}

interface WriteOpts {
  color?: string;
  width?: number;
  align?: "right";
  bold?: boolean;
  charSpacing?: number;
}

/**
 * A proper document, not a dump: letterhead with the Open Dram mark, a
 * document-control box carrying the §14 provenance block, a stat strip, then
 * Subjects / Wallets / Transactions tables with the same CBA values as the
 * XLSX/MD/JSON exports. Landscape A4; footer with page numbers on every page.
 */
export async function exportPdf(
  vault: Vault,
  rawScope: unknown,
): Promise<ExportResult> {
  const scope: ResolvedExportScope = exportScopeSchema.parse(rawScope ?? {});
  const data = collect(vault, scope);
  const locale = vault.config.locale;
  const profile = packExportProfile(vault.state.pack);
  const copy = exportCopy(locale);
  await ensureDir(vault.paths.exportsDir);
  const file = path.join(
    vault.paths.exportsDir,
    `open-dram-${stamp(data.generatedAt)}.pdf`,
  );

  await new Promise<void>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: `${data.org.displayName} — ${copy.ledgerExport}`,
        Creator: "Open Dram",
      },
    });
    registerFonts(doc);
    const out = createWriteStream(file);
    out.on("finish", () => resolve());
    out.on("error", reject);
    doc.pipe(out);

    const pageW = doc.page.width - MARGIN * 2;
    const right = MARGIN + pageW;
    const bottom = () => doc.page.height - 56;
    const m = data.manifest;
    const org = data.org.displayName;

    doc.on("pageAdded", () => {
      write(doc, `Open Dram · ${org} · ${copy.ledgerExport}`, 7.5, MARGIN, 22, {
        color: MUTED,
      });
      rule(doc, 36, LINE, 0.6);
      doc.y = 50;
    });

    // ---- letterhead -------------------------------------------------------
    const logo = path.join(BRAND_DIR, "opendram-icon.png");
    if (existsSync(logo))
      doc.image(logo, MARGIN, 34, { width: 34, height: 34 });
    write(doc, "Open Dram", 15, 86, 38, { bold: true });
    write(doc, copy.caspVault, 6.5, 86, 58, {
      color: GOLD,
      charSpacing: 1.4,
    });
    write(doc, org, 14, right - 340, 38, {
      width: 340,
      align: "right",
      bold: true,
    });
    write(doc, data.org.legalName, 8, right - 340, 58, {
      width: 340,
      align: "right",
      color: MUTED,
    });
    rule(doc, 82, GOLD, 1.4);

    write(doc, copy.ledgerExport, 11, MARGIN, 92, { bold: true });
    write(doc, `generated_at ${m.generatedAtUtc}`, 8, right - 340, 94, {
      width: 340,
      align: "right",
      color: MUTED,
    });

    // ---- document control (§14) ------------------------------------------
    const boxY = 110;
    const boxH = 72;
    doc
      .rect(MARGIN, boxY, pageW, boxH)
      .fillAndStroke(PAPER, LINE)
      .fillColor(INK);
    const colX = [MARGIN + 12, MARGIN + 262, MARGIN + 512];
    const fields: [string, string][][] = [
      [
        ["casp_id", m.caspId],
        ["generated_at", m.generatedAtUtc],
        ["pack", `${m.packId} v${m.packVersion}`],
      ],
      [
        ["entry_seq", `${m.entrySeqFrom}–${m.entrySeqTo}`],
        ["include_seed", String(m.includeSeed)],
        [
          "scope",
          scope.txIds
            ? fill(copy.transactions, { n: scope.txIds.length })
            : scope.from || scope.to || scope.subjectId
              ? `${scope.from ?? "…"} → ${scope.to ?? "…"}${scope.subjectId ? ` · ${scope.subjectId}` : ""}`
              : copy.fullLedger,
        ],
      ],
    ];
    fields.forEach((row, r) => {
      row.forEach(([key, value], c) => {
        write(doc, key.toUpperCase(), 6, colX[c]!, boxY + 10 + r * 24, {
          color: MUTED,
          charSpacing: 0.8,
        });
        write(doc, value, 8.5, colX[c]!, boxY + 19 + r * 24);
      });
    });
    write(doc, "HEAD HASH", 6, MARGIN + 12, boxY + 56, {
      color: MUTED,
      charSpacing: 0.8,
    });
    write(doc, m.headHash, 8.5, MARGIN + 74, boxY + 55);

    // ---- stat strip --------------------------------------------------------
    const stats: [string, number][] = [
      [copy.statSubjects, data.subjects.length],
      [copy.statWallets, data.wallets.length],
      [copy.statTransactions, data.transactions.length],
      [
        copy.statLinks,
        data.subjectWallets.length +
          data.subjectTxs.length +
          data.walletTxs.length,
      ],
    ];
    const statY = boxY + boxH + 14;
    stats.forEach(([label, n], i) => {
      const x = MARGIN + i * 150;
      write(doc, String(n), 13, x, statY, { bold: true });
      write(doc, label, 6.5, x + 26, statY + 4, {
        color: MUTED,
        charSpacing: 0.8,
      });
    });
    doc.y = statY + 26;

    // ---- tables ------------------------------------------------------------
    renderTable(
      doc,
      bottom(),
      copy.subjects,
      localizeColumns(subjectColumns(locale), copy),
      data.subjects,
    );
    doc.moveDown(1);
    renderTable(
      doc,
      bottom(),
      copy.wallets,
      localizeColumns(walletColumns(locale), copy),
      data.wallets,
    );
    doc.moveDown(1);
    renderTable(
      doc,
      bottom(),
      copy.txSection,
      localizeColumns(txColumns(locale), copy),
      data.transactions,
      (t) => t.status === "void",
    );
    doc.moveDown(1);
    renderTable(
      doc,
      bottom(),
      copy.economics,
      localizeColumns(economicsColumns(profile), copy),
      data.transactions,
      (t) => t.status === "void",
    );

    if (data.kyt.length > 0) {
      doc.moveDown(1);
      renderTable(
        doc,
        bottom(),
        copy.kyt,
        localizeColumns(kytColumns(data.transactions, locale), copy),
        data.kyt,
      );
    }
    if (data.riskAssessments.length > 0) {
      doc.moveDown(1);
      renderTable(
        doc,
        bottom(),
        copy.risk,
        localizeColumns(riskColumns(locale), copy),
        data.riskAssessments,
      );
    }

    // ---- footer on every page ----------------------------------------------
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const fy = doc.page.height - 34;
      rule(doc, fy - 6, LINE, 0.5);
      write(doc, copy.footer, 6.8, MARGIN, fy, { color: MUTED });
      write(
        doc,
        fill(copy.page, { n: i + 1, total: range.count }),
        6.8,
        right - 198,
        fy,
        {
          width: 198,
          align: "right",
          color: MUTED,
        },
      );
    }
    doc.flushPages();
    doc.end();
  });

  await vault.audit("export.pdf", "vault", vault.config.vaultId, {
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

export function registerFonts(doc: PDFKit.PDFDocument): void {
  const font = (name: string, fallback?: string) => {
    const p = path.join(FONT_DIR, `${name}.ttf`);
    doc.registerFont(name, existsSync(p) || !fallback ? p : fallback);
  };
  const regular = path.join(FONT_DIR, "NotoSans.ttf");
  const regularArm = path.join(FONT_DIR, "NotoSansArmenian.ttf");
  doc.registerFont(LATIN, regular);
  doc.registerFont(ARMENIAN, regularArm);
  font(LATIN_BOLD, regular);
  font(ARMENIAN_BOLD, regularArm);
}

export function rule(
  doc: PDFKit.PDFDocument,
  y: number,
  color: string,
  w: number,
) {
  doc
    .moveTo(MARGIN, y)
    .lineTo(doc.page.width - MARGIN, y)
    .lineWidth(w)
    .stroke(color);
}

/** Section title with a gold mark + a table with dark header and zebra rows. */
export function renderTable<Row>(
  doc: PDFKit.PDFDocument,
  bottomY: number,
  title: string,
  cols: PdfColumn<Row>[],
  rows: Row[],
  dimRow?: (row: Row) => boolean,
): void {
  const tableW = cols.reduce((w, c) => w + c.w, 0);
  const drawSectionTitle = () => {
    doc
      .rect(MARGIN, doc.y + 3, 5, 5)
      .fill(GOLD)
      .fillColor(INK);
    write(doc, title, 11, MARGIN + 11, doc.y, { bold: true });
    doc.y += 6;
  };
  const drawHeader = () => {
    let x = MARGIN;
    const y = doc.y;
    doc.rect(MARGIN, y, tableW, ROW_H).fill(INK);
    for (const c of cols) {
      write(doc, c.label.toUpperCase(), 6.5, x + 3, y + 4, {
        color: HEADER_FG,
        width: c.w - 6,
        align: c.align,
        charSpacing: 0.4,
      });
      x += c.w;
    }
    doc.y = y + ROW_H;
  };
  drawSectionTitle();
  drawHeader();
  rows.forEach((row, i) => {
    if (doc.y + ROW_H > bottomY) {
      doc.addPage();
      drawHeader();
    }
    let x = MARGIN;
    const y = doc.y;
    if (i % 2 === 1) doc.rect(MARGIN, y, tableW, ROW_H).fill(PAPER);
    const color = dimRow?.(row) ? FAINT : INK;
    for (const c of cols) {
      const v = c.value(row);
      write(
        doc,
        v === null || v === undefined ? "" : String(v),
        7.5,
        x + 3,
        y + 3.5,
        { color, width: c.w - 6, align: c.align },
      );
      x += c.w;
    }
    doc
      .moveTo(MARGIN, y + ROW_H)
      .lineTo(MARGIN + tableW, y + ROW_H)
      .lineWidth(0.35)
      .stroke(LINE);
    doc.y = y + ROW_H;
  });
}

/**
 * IDs are 30+ chars; the full value lives in the XLSX/MD/JSON exports. The
 * PDF keeps both ends so rows stay distinguishable (seed ids share a prefix).
 */
export function shortId(id: string): string {
  return id.length > 16 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

/** Same CBA variables as the XLSX Subjects sheet (and cba-export.json). */
function subjectColumns(locale: string = "en"): PdfColumn<ExportSubject>[] {
  return [
    { label: "#", w: 24, align: "right", value: (s) => s.localNo },
    { label: "customer_id", w: 76, value: (s) => shortId(s.id) },
    { label: "Name", w: 100, value: (s) => s.displayName },
    { label: "Type", w: 48, value: (s) => s.kindCba },
    { label: "Status", w: 50, value: (s) => s.statusCba },
    { label: "KYC", w: 60, value: (s) => s.kycStatusCba },
    { label: "Risk", w: 44, value: (s) => exportEnum(locale, s.risk) },
    { label: "Res", w: 48, value: (s) => s.residencyIso3 },
    { label: "Nat", w: 48, value: (s) => s.nationalityIso3 },
    {
      label: "Doc",
      w: 96,
      value: (s) => `${exportEnum(locale, s.docType)} ${s.docNumber}`.trim(),
    },
    { label: "Doc ctry", w: 40, value: (s) => s.docCountryIso3 },
    { label: "Tax ID", w: 70, value: (s) => s.taxId },
  ];
}

/** Same CBA variables as the XLSX Wallets sheet. */
export function localizeColumns<Row>(
  cols: PdfColumn<Row>[],
  copy: ExportCopy,
): PdfColumn<Row>[] {
  return cols.map((col) => ({ ...col, label: columnLabel(copy, col.label) }));
}

export function walletColumns(
  locale: string = "en",
): PdfColumn<ExportWallet>[] {
  return [
    { label: "#", w: 24, align: "right", value: (w) => w.localNo },
    { label: "wallet_id", w: 76, value: (w) => shortId(w.id) },
    { label: "Label", w: 100, value: (w) => w.label },
    { label: "Chain (CAIP-2)", w: 138, value: (w) => w.chainCaip2 },
    { label: "Address", w: 160, value: (w) => w.address },
    {
      label: "Ownership",
      w: 60,
      value: (w) => exportEnum(locale, w.addressType),
    },
    { label: "Status", w: 44, value: (w) => exportEnum(locale, w.status) },
    { label: "Risk", w: 44, value: (w) => exportEnum(locale, w.risk) },
    { label: "Subjects", w: 100, value: (w) => w.subjectNames.join("; ") },
  ];
}

/** §4.10/§14 variables, same values as the XLSX Transactions sheet. */
export function txColumns(locale: string = "en"): PdfColumn<ExportTx>[] {
  const internal = exportCopy(locale).internal;
  return [
    { label: "#", w: 24, align: "right", value: (t) => t.localNo },
    { label: "tx_id", w: 76, value: (t) => shortId(t.id) },
    { label: "occurred_at", w: 96, value: (t) => t.occurredAtUtc },
    { label: "Status", w: 48, value: (t) => t.statusCba },
    { label: "Dir", w: 40, value: (t) => t.directionCba },
    { label: "Asset", w: 36, value: (t) => t.asset },
    {
      label: "amount_minor",
      w: 72,
      align: "right",
      value: (t) => t.amountMinor,
    },
    {
      label: "Dec",
      w: 24,
      align: "right",
      value: (t) => t.assetDecimals,
    },
    { label: "fee_minor", w: 56, align: "right", value: (t) => t.feeMinor },
    { label: "fee_asset", w: 44, value: (t) => t.feeAsset ?? "—" },
    { label: "txid", w: 90, value: (t) => t.txid },
    {
      label: "Subject",
      w: 80,
      value: (t) =>
        t.primarySubjectName ?? (t.kind === "internal" ? internal : "—"),
    },
  ];
}

export function kytColumns(
  txs: { id: string; localNo: number }[],
  locale: string = "en",
): PdfColumn<KytEntry>[] {
  const no = new Map(txs.map((t) => [t.id, t.localNo]));
  return [
    {
      label: "tx #",
      w: 34,
      align: "right",
      value: (e) => no.get(e.txId) ?? shortId(e.txId),
    },
    { label: "Severity", w: 52, value: (e) => exportEnum(locale, e.severity) },
    { label: "Factor", w: 240, value: (e) => e.factor },
    { label: "Category", w: 70, value: (e) => exportEnum(locale, e.category) },
    { label: "Score", w: 40, align: "right", value: (e) => e.score ?? "—" },
    {
      label: "Decision",
      w: 52,
      value: (e) => (e.decision ? exportEnum(locale, e.decision) : "—"),
    },
    { label: "Source", w: 50, value: (e) => exportEnum(locale, e.source) },
    { label: "At", w: 110, value: (e) => e.at },
  ];
}

export function riskColumns(
  locale: string = "en",
): PdfColumn<RiskAssessment>[] {
  return [
    {
      label: "Target",
      w: 90,
      value: (a) => `${a.targetKind} ${shortId(a.targetId)}`,
    },
    { label: "Form", w: 180, value: (a) => `${a.formName} v${a.formVersion}` },
    { label: "Score", w: 40, align: "right", value: (a) => a.score },
    { label: "Level", w: 60, value: (a) => exportEnum(locale, a.level) },
    { label: "Note", w: 220, value: (a) => a.note },
    { label: "At", w: 110, value: (a) => a.at },
  ];
}

/** Price, rails, and the fee split. Same values as the XLSX economics columns. */
export function pdfEconomicsLabels(
  profile: "cba" | "generic" | "mica_rts" = "cba",
): string[] {
  return economicsColumns(profile).map((c) => c.label);
}

export function economicsColumns(
  profile: "cba" | "generic" | "mica_rts" = "cba",
): PdfColumn<ExportTx>[] {
  const rateLabel = profile === "cba" ? "cba_rate" : "ref_rate";
  return [
    { label: "#", w: 28, align: "right", value: (t) => t.localNo },
    { label: "price", w: 56, align: "right", value: (t) => t.price ?? "—" },
    {
      label: "notional",
      w: 64,
      align: "right",
      value: (t) => t.notionalQuote ?? "—",
    },
    { label: "settlement", w: 52, value: (t) => t.settlement },
    { label: "network", w: 44, value: (t) => t.network ?? "—" },
    {
      label: rateLabel,
      w: 52,
      align: "right",
      value: (t) => t.calcRateNum ?? "—",
    },
    {
      label: "tx_rate",
      w: 52,
      align: "right",
      value: (t) => t.txRateNum ?? "—",
    },
    { label: "provided_asset", w: 52, value: (t) => t.providedAsset ?? "—" },
    {
      label: "provided_rail",
      w: 64,
      value: (t) => t.providedRail ?? "—",
    },
    {
      label: "fee_type",
      w: 52,
      value: (t) => t.feeType ?? "—",
    },
    {
      label: "fee_amount_minor",
      w: 64,
      align: "right",
      value: (t) => t.feeAmountMinor ?? "—",
    },
    { label: "fee_asset", w: 40, value: (t) => t.feeAsset ?? "—" },
    {
      label: "vat_amount_minor",
      w: 64,
      align: "right",
      value: (t) => t.vatAmountMinor ?? "—",
    },
  ];
}

const ARMENIAN_RE = /[\u0530-\u058F\uFB13-\uFB17]/;

/**
 * Draw a string at (x, y), switching fonts per Armenian/non-Armenian run.
 * Truncates to opts.width when given; right-aligns within it on request.
 */
export function write(
  doc: PDFKit.PDFDocument,
  text: string,
  size: number,
  x: number,
  y: number,
  opts: WriteOpts = {},
): void {
  const { color = INK, width, align, bold = false, charSpacing = 0 } = opts;
  const face = (arm: boolean) =>
    arm ? (bold ? ARMENIAN_BOLD : ARMENIAN) : bold ? LATIN_BOLD : LATIN;
  const runs = splitRuns(text);
  doc.fontSize(size).fillColor(color);
  const measure = (t: string, arm: boolean) =>
    doc.font(face(arm)).widthOfString(t) +
    charSpacing * Math.max(0, t.length - 1);
  const totalWidth = runs.reduce((w, r) => w + measure(r.text, r.armenian), 0);
  let cursor = x;
  if (align === "right" && width) cursor = x + Math.max(0, width - totalWidth);
  let remaining = width ?? Number.POSITIVE_INFINITY;
  for (const r of runs) {
    doc.font(face(r.armenian));
    let piece = r.text;
    let truncated = false;
    while (piece && measure(piece, r.armenian) > remaining) {
      piece = piece.slice(0, -1);
      truncated = true;
    }
    if (truncated && piece) {
      piece = `${piece.slice(0, Math.max(0, piece.length - 1))}…`;
      while (piece.length > 1 && measure(piece, r.armenian) > remaining)
        piece = `${piece.slice(0, -2)}…`;
    }
    if (!piece) break;
    doc.text(piece, cursor, y, {
      lineBreak: false,
      continued: false,
      characterSpacing: charSpacing,
    });
    const w = measure(piece, r.armenian);
    cursor += w;
    remaining -= w;
  }
  doc.x = x;
  doc.y = y + size * 1.3;
}

/** Width of a string as `write` would draw it (Armenian/Latin runs, no truncation). */
export function textWidth(
  doc: PDFKit.PDFDocument,
  text: string,
  size: number,
  bold = false,
): number {
  doc.fontSize(size);
  let w = 0;
  for (const r of splitRuns(text)) {
    doc.font(
      r.armenian
        ? bold
          ? ARMENIAN_BOLD
          : ARMENIAN
        : bold
          ? LATIN_BOLD
          : LATIN,
    );
    w += doc.widthOfString(r.text);
  }
  return w;
}

function splitRuns(text: string): { text: string; armenian: boolean }[] {
  const runs: { text: string; armenian: boolean }[] = [];
  for (const ch of text) {
    const arm = ARMENIAN_RE.test(ch);
    const last = runs[runs.length - 1];
    // Spaces join any run; Latin punctuation only joins a Latin run, because
    // the Armenian face has no glyphs for commas, digits or brackets.
    if (
      last &&
      (last.armenian === arm ||
        /\s/.test(ch) ||
        (!last.armenian && /[\d.,:;()\-–—·]/.test(ch)))
    )
      last.text += ch;
    else runs.push({ text: ch, armenian: arm });
  }
  return runs;
}
