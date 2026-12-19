import PDFDocument from "pdfkit";
import type {
  InstructionAmountRow,
  InstructionField,
  InstructionModel,
  InstructionTable,
} from "./instruction-model.ts";
import {
  GOLD,
  INK,
  LINE,
  MARGIN,
  MUTED,
  PAPER,
  registerFonts,
  rule,
  textWidth,
  write,
} from "./pdf.ts";
import { fill } from "./copy.ts";

const HEADER_FG = "#F7F3EA";
const ALERT = "#B42318";
const ALERT_BG = "#FDF0EE";
/** First y on a continuation page, below the running header. */
const TOP = 52;

/**
 * Lay out an instruction model on portrait A4. Pure layout: every word comes
 * from the model. Tables repeat their header on each page, long text wraps
 * and paginates, the confirmation and both signature areas always stay
 * together on the last page, and every page carries "Page n of N".
 */
export interface InstructionLayout {
  pages: number;
  /** 0-based page holding the confirmation and both signature areas. */
  signaturePage: number;
  /** Per table key, every 0-based page its column header was drawn on. */
  headerPages: Record<string, number[]>;
}

export async function renderInstructionPdf(
  model: InstructionModel,
): Promise<{ bytes: Buffer; layout: InstructionLayout }> {
  let info: InstructionLayout | null = null;
  const bytes = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      layout: "portrait",
      margin: MARGIN,
      bufferPages: true,
      info: {
        Title: `${model.title} № ${model.txNo}`,
        Subject: model.txId,
        Author: model.company.name,
        Creator: "Open Dram",
      },
    });
    registerFonts(doc);
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    try {
      info = layout(doc, model);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
  return { bytes, layout: info! };
}

/** Greedy word wrap with the Armenian/Latin run measurement of `write`. */
export function wrapText(
  doc: PDFKit.PDFDocument,
  text: string,
  size: number,
  width: number,
  bold = false,
): string[] {
  const fits = (s: string) => textWidth(doc, s, size, bold) <= width;
  const out: string[] = [];
  for (const para of text.split("\n")) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of para.split(/ +/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) out.push(line);
      // A single token wider than the column (an address) breaks by character.
      let rest = word;
      while (!fits(rest) && rest.length > 1) {
        let n = rest.length - 1;
        while (n > 1 && !fits(rest.slice(0, n))) n--;
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    out.push(line);
  }
  return out;
}

function layout(
  doc: PDFKit.PDFDocument,
  m: InstructionModel,
): InstructionLayout {
  let page = 0;
  const headerPages: Record<string, number[]> = {};
  const pageW = doc.page.width - MARGIN * 2;
  const left = MARGIN;
  const right = MARGIN + pageW;
  const bottom = doc.page.height - 52;
  let y = 0;

  doc.on("pageAdded", () => {
    write(doc, `${m.company.name} · ${m.title} № ${m.txNo}`, 7.5, left, 24, {
      color: MUTED,
      width: pageW,
    });
    rule(doc, 38, LINE, 0.6);
  });
  const newPage = () => {
    doc.addPage();
    page += 1;
    y = TOP;
  };
  const ensure = (h: number) => {
    if (y + h > bottom) newPage();
  };

  // ---- letterhead ----------------------------------------------------------------
  const headW = 290;
  let ly = 38;
  for (const line of wrapText(doc, m.company.name, 12.5, headW, true)) {
    write(doc, line, 12.5, left, ly, { bold: true });
    ly += 16;
  }
  if (m.company.tradingName) {
    write(doc, m.company.tradingName, 8, left, ly, {
      color: MUTED,
      width: headW,
    });
    ly += 11;
  }
  ly += 2;
  // Pack "label: value" pairs onto shared lines while they fit.
  const parts = m.company.fields.map((f) => `${f.label}: ${f.value}`);
  const packed: string[] = [];
  for (const part of parts) {
    const last = packed[packed.length - 1];
    if (last !== undefined && textWidth(doc, `${last} · ${part}`, 7.5) <= headW)
      packed[packed.length - 1] = `${last} · ${part}`;
    else packed.push(part);
  }
  for (const part of packed)
    for (const line of wrapText(doc, part, 7.5, headW)) {
      write(doc, line, 7.5, left, ly, { color: MUTED });
      ly += 10;
    }
  const titleW = 210;
  const titleSize = textWidth(doc, m.title, 20, true) > titleW ? 16 : 20;
  write(doc, m.title, titleSize, right - titleW, 36, {
    bold: true,
    width: titleW,
    align: "right",
  });
  write(doc, m.subtitle, 9, right - titleW, 64, {
    width: titleW,
    align: "right",
  });
  write(doc, `${m.dateLabel}: ${m.dateTime}`, 8, right - titleW, 78, {
    width: titleW,
    align: "right",
    color: MUTED,
  });
  y = Math.max(ly, 90) + 4;
  rule(doc, y, GOLD, 1.3);
  y += 11;

  // ---- void / superseded / correction banner -------------------------------------
  if (m.status.banner) {
    const lines = wrapText(doc, m.status.banner, 9, pageW - 20, true);
    const h = lines.length * 12 + 12;
    doc.rect(left, y, pageW, h).fillAndStroke(ALERT_BG, ALERT);
    lines.forEach((line, i) =>
      write(doc, line, 9, left + 10, y + 7 + i * 12, {
        bold: true,
        color: ALERT,
      }),
    );
    y += h + 12;
  }

  const sectionTitle = (title: string, keepWith: number) => {
    ensure(20 + keepWith);
    doc.rect(left, y + 3.5, 5, 5).fill(GOLD);
    write(doc, title, 10.5, left + 11, y, { bold: true });
    y += 18;
  };

  // ---- details grid ------------------------------------------------------------------
  /** Two columns; each cell is a small label above its value. */
  const grid = (fields: InstructionField[]) => {
    const colW = pageW / 2;
    const cell = (f: InstructionField | undefined) => {
      if (!f) return { label: [] as string[], value: [] as string[], h: 0 };
      const label = wrapText(doc, f.label, 6.6, colW - 14);
      const value = wrapText(doc, f.value || "—", 8.6, colW - 14);
      return { label, value, h: label.length * 8.2 + value.length * 10.8 + 6 };
    };
    for (let i = 0; i < fields.length; i += 2) {
      const cells = [cell(fields[i]), cell(fields[i + 1])];
      const h = Math.max(...cells.map((c) => c.h));
      ensure(h);
      cells.forEach((c, col) => {
        const x = left + col * colW + 2;
        let cy = y + 3;
        for (const line of c.label) {
          write(doc, line, 6.6, x, cy, { color: MUTED });
          cy += 8.2;
        }
        for (const line of c.value) {
          write(doc, line, 8.6, x, cy);
          cy += 10.8;
        }
      });
      y += h;
      doc.moveTo(left, y).lineTo(right, y).lineWidth(0.4).stroke(LINE);
    }
    y += 10;
  };

  sectionTitle(m.details.title, 30);
  grid(m.details.fields);

  // ---- movement / service tables -----------------------------------------------------
  const table = (t: InstructionTable) => {
    const total = t.columns.reduce((s, c) => s + c.width, 0);
    const widths = t.columns.map((c) => (c.width / total) * pageW);
    const headLines = t.columns.map((c, i) =>
      wrapText(doc, c.label, 6.8, widths[i]! - 6, true),
    );
    const headH = Math.max(...headLines.map((l) => l.length)) * 8.6 + 8;
    const drawHeader = () => {
      (headerPages[t.key] ??= []).push(page);
      doc.rect(left, y, pageW, headH).fill(INK);
      let x = left;
      t.columns.forEach((c, i) => {
        headLines[i]!.forEach((line, j) =>
          write(doc, line, 6.8, x + 3, y + 4.5 + j * 8.6, {
            bold: true,
            color: HEADER_FG,
            width: widths[i]! - 6,
            align: c.align === "right" ? "right" : undefined,
          }),
        );
        x += widths[i]!;
      });
      y += headH;
    };
    const cellLines = (row: string[]) =>
      row.map((v, i) => wrapText(doc, v, 7.6, widths[i]! - 6));
    const first = t.rows[0] ? cellLines(t.rows[0]) : [];
    const firstH = first.length
      ? Math.max(...first.map((l) => l.length)) * 10 + 7
      : 0;
    sectionTitle(t.title, headH + firstH);
    drawHeader();
    t.rows.forEach((row, r) => {
      const lines = r === 0 ? first : cellLines(row);
      const h = Math.max(...lines.map((l) => l.length)) * 10 + 7;
      if (y + h > bottom) {
        newPage();
        drawHeader();
      }
      if (r % 2 === 1) doc.rect(left, y, pageW, h).fill(PAPER);
      let x = left;
      t.columns.forEach((c, i) => {
        lines[i]!.forEach((line, j) =>
          write(doc, line, 7.6, x + 3, y + 4 + j * 10, {
            width: widths[i]! - 6,
            align: c.align === "right" ? "right" : undefined,
          }),
        );
        x += widths[i]!;
      });
      y += h;
      doc.moveTo(left, y).lineTo(right, y).lineWidth(0.35).stroke(LINE);
    });
    // Subtotal under the value column.
    const at = Math.max(
      t.columns.findIndex((c) => c.key === "value" || c.key === "price"),
      1,
    );
    const labelW = widths.slice(0, at).reduce((s, w) => s + w, 0);
    const totalH = 18;
    if (y + totalH > bottom) {
      newPage();
      drawHeader();
    }
    doc.rect(left, y, pageW, totalH).fill(PAPER);
    write(doc, t.totalLabel, 8.2, left + 3, y + 5, {
      bold: true,
      width: labelW - 6,
      align: "right",
    });
    write(doc, t.total, 8.2, left + labelW + 3, y + 5, {
      bold: true,
      width: widths[at]! - 6,
      align: "right",
    });
    y += totalH;
    doc.moveTo(left, y).lineTo(right, y).lineWidth(0.9).stroke(INK);
    y += 12;
  };
  for (const t of m.tables) table(t);

  // ---- payment -----------------------------------------------------------------------
  if (m.payment && m.payment.fields.length > 0) {
    sectionTitle(m.payment.title, 20);
    grid(m.payment.fields);
  }

  // ---- charges and summary (each kept on one page) -----------------------------------
  const amountRows = (
    title: string,
    rows: InstructionAmountRow[],
    note: string | null,
  ) => {
    const labelW = 240;
    const valueW = 118;
    const detailW = pageW - labelW - valueW;
    const measured = rows.map((r) => {
      const size = r.emphasis ? 9.4 : 8.4;
      const label = wrapText(doc, r.label, size, labelW - 8, r.emphasis);
      const detail = r.detail ? wrapText(doc, r.detail, 7.4, detailW - 8) : [];
      const h =
        Math.max(label.length * (size + 3.2), detail.length * 9.6, 10) + 4.6;
      return { r, size, label, detail, h };
    });
    const noteLines = note ? wrapText(doc, note, 7.4, pageW) : [];
    const blockH =
      measured.reduce((s, x) => s + x.h, 0) + noteLines.length * 10 + 6;
    sectionTitle(title, blockH);
    for (const { r, size, label, detail, h } of measured) {
      if (r.emphasis) {
        doc.rect(left, y, pageW, h).fill(PAPER);
        doc.moveTo(left, y).lineTo(right, y).lineWidth(0.9).stroke(INK);
      }
      label.forEach((line, j) =>
        write(doc, line, size, left + 4, y + 2.4 + j * (size + 3.2), {
          bold: r.emphasis,
        }),
      );
      detail.forEach((line, j) =>
        write(doc, line, 7.4, left + labelW, y + 3.4 + j * 9.6, {
          color: MUTED,
        }),
      );
      write(doc, r.value, size, right - valueW, y + 2.4, {
        bold: r.emphasis,
        width: valueW - 4,
        align: "right",
      });
      y += h;
      if (!r.emphasis)
        doc.moveTo(left, y).lineTo(right, y).lineWidth(0.35).stroke(LINE);
    }
    if (noteLines.length) {
      y += 4;
      for (const line of noteLines) {
        write(doc, line, 7.4, left, y, { color: MUTED });
        y += 10;
      }
    }
    y += 8;
  };
  amountRows(m.charges.title, m.charges.rows, null);
  amountRows(m.summary.title, m.summary.rows, m.summary.note);

  // ---- customer comment (wraps and paginates line by line) ---------------------------
  if (m.comment) {
    const lines = wrapText(doc, m.comment.text, 8.6, pageW);
    sectionTitle(m.comment.title, 12);
    for (const line of lines) {
      ensure(12);
      write(doc, line, 8.6, left, y);
      y += 12;
    }
    y += 4;
  }

  // ---- confirmation + both signature areas, always together -------------------------
  const confirm = wrapText(doc, m.confirmation, 8.2, pageW);
  const gap = 24;
  const boxW = (pageW - gap) / 2;
  const roles = m.signatures.map((s) => wrapText(doc, s.role, 9, boxW, true));
  const roleH = Math.max(...roles.map((r) => r.length)) * 12;
  const sign = 34;
  const boxH = roleH + sign + 14 + 24 + 16;
  const blockH = confirm.length * 11 + 10 + boxH;
  if (y + blockH > bottom) newPage();
  const signaturePage = page;
  y += Math.max(0, Math.min(16, bottom - y - blockH));
  for (const line of confirm) {
    write(doc, line, 8.2, left, y);
    y += 11;
  }
  y += 10;
  m.signatures.forEach((s, i) => {
    const x = left + i * (boxW + gap);
    let sy = y;
    roles[i]!.forEach((line) => {
      write(doc, line, 9, x, sy, { bold: true });
      sy += 12;
    });
    sy = y + roleH + sign;
    doc
      .moveTo(x, sy)
      .lineTo(x + boxW, sy)
      .lineWidth(0.8)
      .stroke(INK);
    write(doc, s.signatureLabel, 6.6, x, sy + 2.5, { color: MUTED });
    sy += 14;
    write(doc, s.nameLabel, 6.6, x, sy, { color: MUTED });
    write(doc, s.name || " ", 9, x, sy + 8.5, { width: boxW });
    sy += 24;
    write(doc, `${s.dateLabel}:`, 6.6, x, sy + 2, { color: MUTED });
    const dx = x + textWidth(doc, `${s.dateLabel}:`, 6.6) + 6;
    doc
      .moveTo(dx, sy + 10)
      .lineTo(x + boxW * 0.6, sy + 10)
      .lineWidth(0.5)
      .stroke(MUTED);
  });
  y += boxH;

  // ---- footer, page numbers and the void/superseded mark on every page ---------------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = doc.page.height - 34;
    rule(doc, fy - 6, LINE, 0.5);
    write(doc, m.footer, 6.8, left, fy, { color: MUTED, width: pageW - 120 });
    write(
      doc,
      fill(m.pageLabel, { n: i + 1, total: range.count }),
      6.8,
      right - 110,
      fy,
      {
        width: 110,
        align: "right",
        color: MUTED,
      },
    );
    if (m.status.mark) {
      let size = 64;
      while (size > 24 && textWidth(doc, m.status.mark, size, true) > 470)
        size -= 4;
      const w = textWidth(doc, m.status.mark, size, true);
      const cx = doc.page.width / 2;
      const cy = doc.page.height / 2;
      doc.save();
      doc.rotate(-35, { origin: [cx, cy] });
      doc.fillOpacity(0.13);
      write(doc, m.status.mark, size, cx - w / 2, cy - size / 2, {
        bold: true,
        color: ALERT,
      });
      doc.restore();
    }
  }
  doc.flushPages();
  return { pages: range.count, signaturePage, headerPages };
}
