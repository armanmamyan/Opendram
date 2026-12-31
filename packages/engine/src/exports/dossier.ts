import { existsSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import { PDFDocument as PdfLib } from "pdf-lib";
import { z } from "zod";
import type { FileEntry } from "../schema/index.ts";
import { packExportProfile } from "../schema/pack.ts";
import { EngineError } from "../protocol/errors.ts";
import { ensureDir, fs, writeAtomic } from "../vault/fs.ts";
import { filePath, listFiles } from "../vault/files.ts";
import { getSubject } from "../vault/subjects.ts";
import { validate } from "../vault/validate.ts";
import type { Vault } from "../vault/vault.ts";
import { BRAND_DIR } from "./assets.ts";
import {
  GOLD,
  LINE,
  MARGIN,
  MUTED,
  PAPER,
  economicsColumns,
  kytColumns,
  localizeColumns,
  registerFonts,
  renderTable,
  riskColumns,
  rule,
  shortId,
  txColumns,
  walletColumns,
  write,
  type PdfColumn,
} from "./pdf.ts";
import { exportCopy, exportEnum, fill } from "./copy.ts";
import { collect, stamp } from "./scope.ts";

export const DOSSIER_SECTIONS = [
  "profile",
  "kyc",
  "risk",
  "wallets",
  "transactions",
  "kyt",
  "documents",
] as const;
export type DossierSection = (typeof DOSSIER_SECTIONS)[number];

export const dossierInputSchema = z.object({
  subjectId: z.string().min(1),
  /** Narrow the transaction sections to these rows; all of the user's otherwise. */
  txIds: z.array(z.string()).optional(),
  sections: z.array(z.enum(DOSSIER_SECTIONS)).min(1),
  /** Stored subject files to include: images are embedded, PDFs appended. */
  fileIds: z.array(z.string()).default([]),
  title: z.string().optional(),
});
export type DossierInput = z.input<typeof dossierInputSchema>;

export interface DossierResult {
  path: string;
  pages: number;
  images: number;
  appendedPdfs: number;
  /** Files that were listed but could not be embedded or appended. */
  skipped: { name: string; reason: string }[];
}

type Kind = "jpeg" | "png" | "pdf" | "other";

function sniff(bytes: Uint8Array): Kind {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "jpeg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return "png";
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  )
    return "pdf";
  return "other";
}

function sizeLabel(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

interface LoadedFile {
  entry: FileEntry;
  bytes: Uint8Array;
  kind: Kind;
}

/**
 * One PDF per user for a regulator or bank request: profile, KYC, risk,
 * wallets, transactions with KYT, an index of documents, then the selected
 * KYC photos embedded page by page and uploaded PDFs appended at the end.
 * pdfkit draws the dossier; pdf-lib appends the source PDFs unchanged.
 */
export async function exportDossierPdf(
  vault: Vault,
  raw: unknown,
): Promise<DossierResult> {
  const input = validate(dossierInputSchema, raw);
  const subjectRec = getSubject(vault, input.subjectId);
  const s = subjectRec.meta;
  const want = new Set(input.sections);
  const data = collect(vault, {
    subjectId: s.id,
    txIds: input.txIds && input.txIds.length > 0 ? input.txIds : undefined,
    includeSeed: s.seed,
  });
  const locale = vault.config.locale;
  const profile = packExportProfile(vault.state.pack);
  const copy = exportCopy(locale);
  const stored = listFiles(vault, s.id);
  const files: LoadedFile[] = [];
  for (const id of input.fileIds) {
    const entry = stored.find((f) => f.id === id);
    if (!entry)
      throw new EngineError("FILE_NOT_FOUND", { field: "fileIds", detail: id });
    const bytes = new Uint8Array(
      await fs.readFile(await filePath(vault, s.id, id)),
    );
    files.push({ entry, bytes, kind: sniff(bytes) });
  }
  const skipped: DossierResult["skipped"] = [];
  const images = files.filter((f) => f.kind === "jpeg" || f.kind === "png");
  const pdfs = files.filter((f) => f.kind === "pdf");
  for (const f of files)
    if (f.kind === "other")
      skipped.push({ name: f.entry.name, reason: "not-embeddable" });

  // Load appended PDFs first so the footer can count their pages.
  const sources: { file: LoadedFile; doc: PdfLib }[] = [];
  for (const f of pdfs) {
    try {
      sources.push({ file: f, doc: await PdfLib.load(f.bytes) });
    } catch {
      skipped.push({ name: f.entry.name, reason: "pdf-damaged" });
    }
  }
  const appendedPages = sources.reduce((n, x) => n + x.doc.getPageCount(), 0);

  const main = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: `${s.displayName} — dossier`,
        Subject: s.id,
        Creator: "Open Dram",
      },
    });
    registerFonts(doc);
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageW = doc.page.width - MARGIN * 2;
    const right = MARGIN + pageW;
    const bottom = () => doc.page.height - 56;
    const org = data.org.displayName;
    doc.on("pageAdded", () => {
      write(doc, `Open Dram · ${org} · ${s.displayName}`, 7.5, MARGIN, 22, {
        color: MUTED,
      });
      rule(doc, 36, LINE, 0.6);
      doc.y = 50;
    });
    const sectionGap = () => {
      doc.moveDown(1);
      if (doc.y > bottom() - 60) doc.addPage();
    };
    const kv = (title: string, rows: [string, string][]) => {
      doc.rect(MARGIN, doc.y + 3, 5, 5).fill(GOLD);
      write(doc, title, 11, MARGIN + 11, doc.y, { bold: true });
      doc.y += 4;
      const colW = pageW / 2;
      for (let i = 0; i < rows.length; i += 2) {
        if (doc.y + 16 > bottom()) doc.addPage();
        const y = doc.y;
        rows.slice(i, i + 2).forEach(([k, v], col) => {
          const x = MARGIN + col * colW;
          write(doc, k.toUpperCase(), 6, x, y + 1.5, {
            color: MUTED,
            charSpacing: 0.6,
          });
          write(doc, v || "—", 9, x + 120, y, { width: colW - 130 });
        });
        doc.y = y + 16;
      }
    };

    // ---- cover --------------------------------------------------------------
    const logo = path.join(BRAND_DIR, "opendram-icon.png");
    if (existsSync(logo))
      doc.image(logo, MARGIN, 34, { width: 34, height: 34 });
    write(doc, org, 15, 86, 38, { bold: true });
    write(doc, data.org.legalName || "CASP", 7, 86, 58, { color: MUTED });
    write(doc, input.title?.trim() || copy.userDossier, 14, right - 340, 38, {
      width: 340,
      align: "right",
      bold: true,
    });
    write(
      doc,
      fill(copy.generated, { when: data.generatedAtUtc }),
      8,
      right - 340,
      58,
      {
        width: 340,
        align: "right",
        color: MUTED,
      },
    );
    rule(doc, 82, GOLD, 1.4);
    doc.rect(MARGIN, 96, pageW, 46).fillAndStroke(PAPER, LINE);
    write(doc, s.displayName, 16, MARGIN + 12, 104, { bold: true });
    write(
      doc,
      fill(copy.statusLine, {
        no: s.localNo,
        id: s.id,
        kind: exportEnum(locale, s.kind),
        statusWord: copy.statusWord,
        status: exportEnum(locale, s.status),
        kyc: exportEnum(locale, s.kycStatus),
        riskWord: copy.riskWord,
        risk: exportEnum(locale, s.risk),
      }),
      8.5,
      MARGIN + 12,
      125,
      { color: MUTED },
    );
    doc.y = 156;

    if (want.has("profile")) {
      kv(copy.profile, [
        [copy.legalName, s.legalName],
        [copy.firstLast, `${s.firstName} ${s.lastName}`.trim()],
        [copy.dob, s.dob ?? ""],
        [copy.residency, s.residency],
        [copy.nationality, s.nationality],
        [
          copy.document,
          `${exportEnum(locale, s.docType)} ${s.docNumber}`.trim(),
        ],
        [copy.docCountry, s.docCountry],
        [copy.docExpires, s.docExpires ?? ""],
        [copy.email, s.email],
        [copy.phone, s.phone],
        [copy.address, s.address],
        [copy.taxId, s.taxId],
        [copy.registration, s.registrationNumber],
        [copy.dueDiligence, exportEnum(locale, s.kycLevel)],
      ]);
    }

    if (want.has("kyc")) {
      sectionGap();
      const cols: PdfColumn<(typeof data.applicants)[number]>[] = [
        {
          label: "Provider",
          w: 60,
          value: (a) => exportEnum(locale, a.provider),
        },
        { label: "Level", w: 110, value: (a) => a.levelName },
        { label: "KYC", w: 70, value: (a) => exportEnum(locale, a.kycStatus) },
        { label: "AML", w: 50, value: (a) => exportEnum(locale, a.amlStatus) },
        {
          label: "Document",
          w: 150,
          value: (a) =>
            [a.docType, a.docCountry, a.docValidUntil]
              .filter(Boolean)
              .join(" · "),
        },
        {
          label: "Risk score",
          w: 56,
          align: "right",
          value: (a) => a.riskScore ?? "—",
        },
        {
          label: "Signals",
          w: 160,
          value: (a) => (a.riskSignals ?? []).map((x) => x.code).join(", "),
        },
        { label: "Updated", w: 96, value: (a) => a.updatedAt },
      ];
      renderTable(
        doc,
        bottom(),
        copy.kyc,
        localizeColumns(cols, copy),
        data.applicants,
      );
    }

    if (want.has("risk")) {
      sectionGap();
      renderTable(
        doc,
        bottom(),
        copy.risk,
        localizeColumns(riskColumns(locale), copy),
        data.riskAssessments,
      );
      const latest = data.riskAssessments
        .filter((a) => a.targetKind === "subject")
        .at(-1);
      if (latest && latest.breakdown.length > 0) {
        doc.moveDown(0.6);
        renderTable(
          doc,
          bottom(),
          fill(copy.latestBreakdown, {
            form: latest.formName,
            version: latest.formVersion,
          }),
          localizeColumns<{ label: string; weight: number }>(
            [
              { label: "Question", w: 520, value: (b) => b.label },
              {
                label: "Weight",
                w: 60,
                align: "right",
                value: (b) => b.weight,
              },
            ],
            copy,
          ),
          latest.breakdown,
        );
      }
    }

    if (want.has("wallets")) {
      sectionGap();
      renderTable(
        doc,
        bottom(),
        copy.wallets,
        localizeColumns(walletColumns(locale), copy),
        data.wallets,
      );
    }

    if (want.has("transactions")) {
      sectionGap();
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
    }

    if (want.has("kyt")) {
      sectionGap();
      renderTable(
        doc,
        bottom(),
        copy.kyt,
        localizeColumns(kytColumns(data.transactions, locale), copy),
        data.kyt,
      );
    }

    if (want.has("documents") || files.length > 0) {
      sectionGap();
      const appendix = new Map<string, string>();
      images.forEach((f, i) => appendix.set(f.entry.id, `A${i + 1}`));
      pdfs.forEach((f, i) => appendix.set(f.entry.id, `B${i + 1}`));
      const cols: PdfColumn<FileEntry>[] = [
        { label: "Appendix", w: 60, value: (f) => appendix.get(f.id) ?? "—" },
        { label: "Document", w: 220, value: (f) => f.name },
        { label: "Kind", w: 70, value: (f) => exportEnum(locale, f.kind) },
        {
          label: "Size",
          w: 60,
          align: "right",
          value: (f) => sizeLabel(f.size),
        },
        { label: "Added", w: 110, value: (f) => f.addedAt },
        { label: "sha256", w: 230, value: (f) => f.sha256 },
      ];
      renderTable(
        doc,
        bottom(),
        copy.documents,
        localizeColumns(cols, copy),
        want.has("documents") ? stored : files.map((f) => f.entry),
      );
      if (pdfs.length > 0) {
        doc.moveDown(0.5);
        write(doc, copy.appendixNote, 7.5, MARGIN, doc.y, { color: MUTED });
      }
    }

    // ---- appendix A: photos, one per page -------------------------------------
    images.forEach((f, i) => {
      doc.addPage();
      write(
        doc,
        `${copy.appendix} A${i + 1} · ${exportEnum(locale, f.entry.kind)} · ${f.entry.name}`,
        11,
        MARGIN,
        doc.y,
        {
          bold: true,
        },
      );
      write(doc, `sha256 ${f.entry.sha256}`, 7, MARGIN, doc.y, {
        color: MUTED,
      });
      const top = doc.y + 6;
      try {
        doc.image(Buffer.from(f.bytes), MARGIN, top, {
          fit: [pageW, doc.page.height - top - 60],
          align: "center",
        });
      } catch {
        skipped.push({ name: f.entry.name, reason: "image" });
        write(doc, copy.imageFailed, 9, MARGIN, top, { color: MUTED });
      }
    });

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const fy = doc.page.height - 34;
      rule(doc, fy - 6, LINE, 0.5);
      write(
        doc,
        fill(copy.dossierFooter, { name: s.displayName, id: shortId(s.id) }),
        6.8,
        MARGIN,
        fy,
        { color: MUTED },
      );
      write(
        doc,
        fill(copy.page, { n: i + 1, total: range.count + appendedPages }),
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

  // ---- appendix B: source PDFs, appended unchanged --------------------------
  const merged = await PdfLib.load(main);
  let appendedPdfs = 0;
  for (const { file, doc: src } of sources) {
    try {
      const pages = await merged.copyPages(src, src.getPageIndices());
      for (const p of pages) merged.addPage(p);
      appendedPdfs += 1;
    } catch {
      skipped.push({ name: file.entry.name, reason: "pdf-copy" });
    }
  }
  const bytes = await merged.save();

  await ensureDir(vault.paths.exportsDir);
  const file = path.join(
    vault.paths.exportsDir,
    `dossier-${s.localNo}-${stamp(data.generatedAt)}.pdf`,
  );
  await writeAtomic(file, bytes);
  await vault.audit("export.dossier", "subject", s.id, {
    file: path.basename(file),
    sections: [...want],
    files: files.length,
    transactions: data.transactions.length,
  });
  return {
    path: file,
    pages: merged.getPageCount(),
    images:
      images.length -
      skipped.filter((x) => x.reason.startsWith("image")).length,
    appendedPdfs,
    skipped,
  };
}
