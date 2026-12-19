import assert from "node:assert/strict";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import PDFDocument from "pdfkit";
import { PDFDocument as PdfLib } from "pdf-lib";
import type { Engine } from "../src/protocol/engine.ts";
import { LOCALES, type Locale } from "../src/schema/enums.ts";
import {
  buildInstructionModel,
  formatMinor,
  type InstructionModel,
} from "../src/exports/instruction-model.ts";
import {
  instructionCopy,
  instructionEnumTable,
} from "../src/exports/instruction-copy.ts";
import {
  renderInstructionPdf,
  wrapText,
} from "../src/exports/instruction-pdf.ts";
import { registerFonts, textWidth } from "../src/exports/pdf.ts";
import {
  expectFail,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";
import {
  amd,
  buyDeal,
  consultancyDeal,
  exchangeDeal,
  instructionParties,
  postDeal,
  sellDeal,
} from "./instruction-fixtures.ts";

const model = (engine: Engine, txId: string, language: Locale = "hy") =>
  buildInstructionModel(engine.current!, txId, language);

const row = (
  m: InstructionModel,
  section: "summary" | "charges",
  key: string,
) => {
  const found = m[section].rows.find((r) => r.key === key);
  assert.ok(found, `${section}.${key} missing`);
  return found;
};

/** "11,350,600.00" in en, "11 350 600,00" (no-break spaces) in hy and ru. */
const fmt = (major: number, locale: Locale) => formatMinor(amd(major), locale);

async function pdfPages(file: string) {
  return (await PdfLib.load(await readFile(file))).getPageCount();
}

test("instruction: the four acceptance cases in all three languages", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const buy = await postDeal(engine, p, buyDeal(p));
    const sell = await postDeal(engine, p, sellDeal(p));
    const exchange = await postDeal(engine, p, exchangeDeal(p));
    const consult = await postDeal(engine, p, consultancyDeal(p));
    assert.equal(fmt(11_350_600, "en"), "11,350,600.00");
    assert.equal(fmt(11_350_600, "hy"), "11\u00a0350\u00a0600,00");
    assert.equal(fmt(11_049_400, "ru"), "11\u00a0049\u00a0400,00");

    for (const lang of LOCALES) {
      const copy = instructionCopy(lang);

      // Form 1 · Buy: total payable including charges.
      const b = model(engine, buy.id, lang);
      assert.equal(b.title, copy.title);
      assert.deepEqual(
        b.summary.rows.map((r) => r.key),
        ["gross", "charges", "payable"],
      );
      assert.equal(row(b, "summary", "gross").value, fmt(11_200_000, lang));
      assert.equal(row(b, "summary", "charges").value, fmt(150_600, lang));
      assert.equal(row(b, "summary", "payable").minor, amd(11_350_600));
      assert.equal(row(b, "summary", "payable").value, fmt(11_350_600, lang));
      assert.equal(row(b, "summary", "payable").emphasis, true);
      assert.equal(row(b, "charges", "reimbursement").value, fmt(13_500, lang));
      assert.equal(
        row(b, "charges", "companyCommission").value,
        fmt(112_000, lang),
      );
      assert.ok(
        row(b, "charges", "companyCommission").detail.includes(
          fmt(11_200_000, lang),
        ),
      );
      assert.equal(row(b, "charges", "vat").value, fmt(25_100, lang));
      assert.ok(row(b, "charges", "vat").label.includes("20"));
      assert.equal(b.tables.length, 1);
      assert.equal(b.tables[0]!.key, "receives");
      assert.equal(b.tables[0]!.total, fmt(11_200_000, lang));

      // Form 2 · Sell: gross proceeds, deductions, net payout.
      const s = model(engine, sell.id, lang);
      assert.deepEqual(
        s.summary.rows.map((r) => r.key),
        ["gross", "deductions", "payout"],
      );
      assert.equal(row(s, "summary", "gross").value, fmt(11_200_000, lang));
      assert.equal(row(s, "summary", "deductions").value, fmt(150_600, lang));
      assert.equal(row(s, "summary", "payout").value, fmt(11_049_400, lang));
      assert.equal(row(s, "summary", "payout").label, copy.sellPayout);

      // Form 3 · Exchange: both valuations, difference 0, charges 42,600.
      const e = model(engine, exchange.id, lang);
      assert.deepEqual(
        e.summary.rows.map((r) => r.key),
        ["gives", "receives", "difference", "payable"],
      );
      assert.equal(row(e, "summary", "gives").value, fmt(12_500_000, lang));
      assert.equal(row(e, "summary", "receives").value, fmt(12_500_000, lang));
      assert.equal(row(e, "summary", "difference").minor, 0);
      assert.equal(row(e, "summary", "difference").value, fmt(0, lang));
      assert.equal(row(e, "summary", "difference").detail, copy.exEqual);
      assert.equal(row(e, "summary", "payable").value, fmt(42_600, lang));
      assert.equal(row(e, "charges", "chargesTotal").value, fmt(42_600, lang));
      // Never both sides added together; the difference is never called commission.
      const all = [...e.summary.rows, ...e.charges.rows];
      assert.ok(!all.some((r) => r.minor === amd(25_000_000)));
      assert.ok(!all.some((r) => r.value.includes(fmt(25_000_000, lang))));
      const diff = row(e, "summary", "difference");
      for (const word of [
        copy.companyCommission,
        copy.exchangeCommission,
        copy.charges,
      ])
        assert.ok(!diff.label.includes(word) && !diff.detail.includes(word));
      assert.ok(!e.charges.rows.some((r) => r.key === "difference"));
      assert.deepEqual(
        e.tables.map((t) => t.key),
        ["gives", "receives"],
      );
      assert.equal(e.tables[1]!.rows.length, 2);

      // Form 4 · Consultancy: itemised services and total payable.
      const c = model(engine, consult.id, lang);
      assert.equal(c.tables[0]!.key, "services");
      assert.deepEqual(
        c.tables[0]!.rows.map((r) => r[1]),
        ["Tax structuring", "Wallet setup"],
      );
      assert.equal(c.tables[0]!.total, fmt(65_000, lang));
      assert.equal(row(c, "summary", "gross").value, fmt(65_000, lang));
      assert.equal(row(c, "charges", "vat").value, fmt(15_700, lang));
      assert.equal(row(c, "summary", "payable").value, fmt(94_200, lang));

      // Every case also renders and writes a file named by number and language.
      for (const tx of [buy, sell, exchange, consult]) {
        const r = unwrap(
          await engine.invoke("export.instructionPdf", {
            txId: tx.id,
            language: lang,
          }),
        );
        assert.equal(r.language, lang);
        assert.equal(
          path.basename(r.path),
          `instruction-${tx.localNo}-${lang}.pdf`,
        );
        assert.equal(await pdfPages(r.path), r.pages);
      }
    }
  });
});

test("instruction: Armenian is the default language and the copy tables are complete", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const buy = await postDeal(engine, p, buyDeal(p));
    const r = unwrap(
      await engine.invoke("export.instructionPdf", { txId: buy.id }),
    );
    assert.equal(r.language, "hy");
    assert.ok(r.path.endsWith("-hy.pdf"));
    assert.equal(model(engine, buy.id).title, "Հանձնարարություն");
  });
  const en = instructionCopy("en");
  for (const lang of LOCALES) {
    const copy = instructionCopy(lang);
    assert.deepEqual(Object.keys(copy).sort(), Object.keys(en).sort());
    for (const [key, value] of Object.entries(copy))
      assert.ok(value.trim(), `${lang}.${key} is empty`);
    const enums = instructionEnumTable(lang);
    for (const [group, values] of Object.entries(instructionEnumTable("en")))
      assert.deepEqual(
        Object.keys(enums[group]!).sort(),
        Object.keys(values).sort(),
      );
  }
  // The Armenian and Russian tables are translated, not English fallbacks.
  for (const lang of ["hy", "ru"] as const) {
    const copy = instructionCopy(lang);
    const same = Object.entries(copy).filter(
      ([k, v]) => v === en[k as keyof typeof en] && k !== "colNo",
    );
    assert.deepEqual(same, []);
  }
});

test("instruction: identical with the customer-signed flag on and off; never prints notes, KYT or hashes", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const tx = await postDeal(engine, p, buyDeal(p), {
      note: "INTERNAL-NOTE-do-not-print",
    });
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "KYT-SECRET mixer exposure",
        category: "exposure",
        severity: "high",
        score: 70,
      }),
    );
    for (const lang of LOCALES) {
      const unsigned = model(engine, tx.id, lang);
      unwrap(
        await engine.invoke("tx.signature.set", { txId: tx.id, signed: true }),
      );
      const signed = model(engine, tx.id, lang);
      assert.deepEqual(signed, unsigned);
      unwrap(
        await engine.invoke("tx.signature.set", { txId: tx.id, signed: false }),
      );
      assert.deepEqual(model(engine, tx.id, lang), unsigned);

      const text = JSON.stringify(unsigned);
      for (const secret of [
        "INTERNAL-NOTE",
        "KYT-SECRET",
        tx.hash,
        tx.prevHash,
        "mixer",
        "risk",
      ])
        assert.ok(!text.includes(secret), `${lang}: ${secret} printed`);
      // Two blank, labelled signature areas with printed names.
      assert.deepEqual(
        unsigned.signatures.map((s) => s.key),
        ["customer", "operator"],
      );
      assert.equal(unsigned.signatures[0].name, "Test Person");
      assert.equal(unsigned.signatures[1].name, "Ani Operator");
    }
    // The rendered layout is identical too.
    const a = await renderInstructionPdf(model(engine, tx.id));
    unwrap(
      await engine.invoke("tx.signature.set", { txId: tx.id, signed: true }),
    );
    const b = await renderInstructionPdf(model(engine, tx.id));
    assert.deepEqual(a.layout, b.layout);
  });
});

test("instruction: long comments wrap within the page and paginate", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const comment = [
      "Հաճախորդը խնդրում է փոխանցումը կատարել երկու մասով։ ".repeat(45).trim(),
      "",
      `Reference ${"X".repeat(300)} end.`,
      "Последняя строка комментария.",
    ].join("\n");
    assert.ok(comment.length <= 4000);
    const tx = await postDeal(
      engine,
      p,
      buyDeal(p, { customerComment: comment }),
    );
    const m = model(engine, tx.id);
    assert.equal(m.comment?.text, comment);
    const r = unwrap(
      await engine.invoke("export.instructionPdf", { txId: tx.id }),
    );
    assert.ok(r.pages! >= 2);
    assert.equal(await pdfPages(r.path), r.pages);

    // Every wrapped line fits the width, including the 300-character token.
    const doc = new PDFDocument({ size: "A4" });
    registerFonts(doc);
    const width = 507;
    const lines = wrapText(doc, comment, 8.6, width);
    assert.ok(lines.length > 20);
    for (const line of lines)
      assert.ok(textWidth(doc, line, 8.6) <= width + 0.01, line);
    assert.equal(lines.join("").replace(/\s/g, ""), comment.replace(/\s/g, ""));
    doc.end();
  });
});

test("instruction: 60+ movement rows span pages, repeat headers, keep both signatures on the last page", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const receives = Array.from({ length: 72 }, (_, i) => ({
      id: `r${i}`,
      asset: "USDT",
      network: i % 2 ? "tron" : "ethereum",
      qty: "100",
      rate: "400",
      destination: {
        kind: "customer_wallet",
        address: `0x${String(i).padStart(40, "a")}`,
      },
    }));
    const tx = await postDeal(engine, p, buyDeal(p, { receives }));
    const m = model(engine, tx.id);
    assert.equal(m.tables[0]!.rows.length, 72);
    assert.equal(m.tables[0]!.total, fmt(72 * 40_000, "hy"));
    const { bytes, layout } = await renderInstructionPdf(m);
    const pages = (await PdfLib.load(bytes)).getPageCount();
    assert.ok(pages >= 3, `expected several pages, got ${pages}`);
    assert.equal(layout.pages, pages);
    assert.equal(layout.signaturePage, pages - 1);
    const headers = layout.headerPages.receives!;
    assert.deepEqual(headers, [...new Set(headers)]);
    assert.ok(
      headers.length >= 3,
      "column header repeated on each continuation page",
    );
    const r = unwrap(
      await engine.invoke("export.instructionPdf", { txId: tx.id }),
    );
    assert.equal(await pdfPages(r.path), pages);
  });
});

test("instruction: unequal exchange shows the signed difference and the higher side", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const base = exchangeDeal(p);
    // Customer gives 12,500,000 and receives 12,000,000: difference +500,000.
    const givesMore = await postDeal(engine, p, {
      ...base,
      receives: [{ ...base.receives[0]!, qty: "30000" }],
    });
    // Customer gives 12,500,000 and receives 13,000,000: difference −500,000.
    const receivesMore = await postDeal(engine, p, {
      ...base,
      receives: [{ ...base.receives[0]!, qty: "32500" }],
    });
    for (const lang of LOCALES) {
      const copy = instructionCopy(lang);
      const a = row(model(engine, givesMore.id, lang), "summary", "difference");
      assert.equal(a.minor, amd(500_000));
      assert.equal(a.value, `+${fmt(500_000, lang)}`);
      assert.equal(a.detail, copy.exHigherGives);
      const b = row(
        model(engine, receivesMore.id, lang),
        "summary",
        "difference",
      );
      assert.equal(b.minor, -amd(500_000));
      assert.equal(b.value, `-${fmt(500_000, lang)}`);
      assert.equal(b.detail, copy.exHigherReceives);
      // Charges do not include the difference.
      const m = model(engine, givesMore.id, lang);
      assert.equal(
        row(m, "summary", "payable").minor,
        m.charges.rows.at(-1)!.minor,
      );
      assert.equal(row(m, "summary", "receives").value, fmt(12_000_000, lang));
    }
  });
});

test("instruction: USD deal with rounding prints USD amounts", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const tx = await postDeal(engine, p, {
      version: 1,
      type: "sell",
      valuationCcy: "USD",
      operator: { id: null, name: "Guest operator" },
      gives: [
        {
          id: "g1",
          asset: "BTC",
          network: "bitcoin",
          qty: "0.00123",
          rate: "61234.57",
          destination: { kind: "company_wallet", walletId: p.treasury.meta.id },
        },
      ],
      charges: {
        exchangeCommissionMinor: 500,
        companyCommission: { mode: "fixed", input: "100" },
      },
      fiat: {
        method: "bank_transfer",
        destination: "customer_account",
        accountRef: "Acba ****0042",
      },
    });
    const m = model(engine, tx.id, "en");
    assert.equal(m.currency, "USD");
    // 0.00123 × 61,234.57 = 75.3185211 → 75.32
    assert.equal(m.tables[0]!.rows[0]![5], "75.32");
    assert.equal(m.tables[0]!.rows[0]![3], "0.00123");
    assert.equal(m.tables[0]!.rows[0]![4], "61,234.57");
    assert.ok(
      m.tables[0]!.columns.find((c) => c.key === "value")!.label.includes(
        "USD",
      ),
    );
    assert.ok(m.charges.title.includes("USD"));
    // Fixed commission 1.00; VAT 20 % of (5.00 + 1.00) = 1.20; payout 75.32 − 7.20.
    assert.equal(row(m, "charges", "companyCommission").value, "1.00");
    assert.equal(
      row(m, "charges", "companyCommission").detail,
      instructionCopy("en").commissionFixed,
    );
    assert.equal(row(m, "charges", "vat").value, "1.20");
    assert.equal(row(m, "summary", "payout").value, "68.12");
    assert.ok(m.payment!.fields.some((f) => f.value.includes("Acba ****0042")));
    assert.equal(m.signatures[1].name, "Guest operator");
    unwrap(
      await engine.invoke("export.instructionPdf", {
        txId: tx.id,
        language: "en",
      }),
    );
  });
});

test("instruction: a reprint is unchanged after the customer, operator, organisation and rates change", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const tx = await postDeal(engine, p, buyDeal(p));
    const before = LOCALES.map((l) => model(engine, tx.id, l));
    unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          id: p.person.meta.id,
          kind: "natural_person",
          displayName: "Renamed Person",
        },
      }),
    );
    unwrap(
      await engine.invoke("org.update", {
        legalName: "Other LLC",
        address: "New address",
        taxId: "99999999",
        companyAccounts: [
          {
            id: "ACC-AMD",
            label: "Changed",
            bank: "Other Bank",
            account: "000",
            ccy: "AMD",
          },
        ],
      }),
    );
    await recordRate(engine, "USDT", "2026-09-02", "399.00");
    const after = LOCALES.map((l) => model(engine, tx.id, l));
    assert.deepEqual(after, before);
    assert.equal(after[0]!.company.name, "Test Desk LLC");
    assert.ok(JSON.stringify(after).includes("Test Person"));
    assert.ok(!JSON.stringify(after).includes("Renamed"));
  });
});

test("instruction: void and corrected rows carry clear markers", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const original = await postDeal(engine, p, buyDeal(p));
    assert.equal(model(engine, original.id).status.kind, "current");
    assert.equal(model(engine, original.id).status.banner, null);

    const adjusted = unwrap(
      await engine.invoke("tx.adjust", {
        id: original.id,
        changes: {
          deal: buyDeal(p, {
            charges: {
              exchangeCommissionMinor: amd(10_000),
              networkCommissionMinor: amd(3_500),
              companyCommission: { mode: "fixed", input: "0" },
            },
          }),
        },
        reason: "commission waived",
      }),
    );
    for (const lang of LOCALES) {
      const copy = instructionCopy(lang);
      const old = model(engine, original.id, lang);
      assert.equal(old.status.kind, "superseded");
      assert.equal(old.status.mark, copy.markSuperseded);
      assert.equal(old.status.relatedId, adjusted.id);
      assert.ok(old.status.banner!.includes(adjusted.id));
      const fixed = model(engine, adjusted.id, lang);
      assert.equal(fixed.status.kind, "correction");
      assert.equal(fixed.status.mark, null);
      assert.equal(fixed.status.relatedNo, original.localNo);
      assert.equal(fixed.status.relatedId, original.id);
      assert.ok(
        fixed.status.banner!.includes(`№ ${original.localNo}`) ||
          fixed.status.banner!.includes(`No. ${original.localNo}`),
      );
      assert.ok(fixed.status.banner!.includes(original.id));
      assert.equal(
        row(fixed, "summary", "payable").value,
        fmt(11_216_200, lang),
      );
      // The reason (internal) is not printed.
      assert.ok(!JSON.stringify(fixed).includes("commission waived"));
    }
    const fixedFile = unwrap(
      await engine.invoke("export.instructionPdf", {
        txId: adjusted.id,
        language: "en",
      }),
    );
    const oldFile = unwrap(
      await engine.invoke("export.instructionPdf", {
        txId: original.id,
        language: "en",
      }),
    );
    assert.notEqual(fixedFile.path, oldFile.path);
    assert.match(
      path.basename(fixedFile.path),
      /^instruction-\d+-correction-[a-z0-9]{6}-en\.pdf$/,
    );
    assert.match(
      path.basename(oldFile.path),
      /^instruction-\d+-superseded-en\.pdf$/,
    );

    const voided = unwrap(
      await engine.invoke("tx.void", {
        id: adjusted.id,
        reason: "customer withdrew",
      }),
    );
    for (const lang of LOCALES) {
      const copy = instructionCopy(lang);
      const v = model(engine, voided.id, lang);
      assert.equal(v.status.kind, "void");
      assert.equal(v.status.mark, copy.markVoid);
      assert.equal(v.status.relatedId, adjusted.id);
      assert.ok(v.status.banner!.startsWith(copy.markVoid));
      assert.ok(!JSON.stringify(v).includes("customer withdrew"));
      const a = model(engine, adjusted.id, lang);
      assert.equal(a.status.kind, "voided");
      assert.equal(a.status.mark, copy.markVoid);
      assert.equal(a.status.relatedId, voided.id);
    }
    const vf = unwrap(
      await engine.invoke("export.instructionPdf", { txId: voided.id }),
    );
    assert.match(
      path.basename(vf.path),
      /^instruction-\d+-void-[a-z0-9]{6}-hy\.pdf$/,
    );
    assert.equal(await pdfPages(vf.path), vf.pages);
  });
});

test("instruction: drafts, non-deal rows and unknown ids are refused on field txId", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const draft = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: {
          bookedAt: "2026-09-02T13:50:00+04:00",
          primarySubjectId: p.person.meta.id,
          deal: buyDeal(p),
        },
      }),
    );
    const d = await engine.invoke("export.instructionPdf", { txId: draft.id });
    expectFail(d, "VALIDATION");
    assert.equal(!d.ok && d.field, "txId");
    assert.match(!d.ok ? (d.detail ?? "") : "", /draft/);

    const plain = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: p.person.meta.id,
          fromWalletId: p.w1.meta.id,
        }),
      }),
    );
    const l = await engine.invoke("export.instructionPdf", { txId: plain.id });
    expectFail(l, "VALIDATION");
    assert.equal(!l.ok && l.field, "txId");

    const u = await engine.invoke("export.instructionPdf", { txId: "TX-NOPE" });
    expectFail(u, "NOT_FOUND");
    assert.equal(!u.ok && u.field, "txId");

    const bad = await engine.invoke("export.instructionPdf", {
      txId: plain.id,
      language: "de",
    } as never);
    expectFail(bad, "VALIDATION");
    // Nothing was written or recorded for refused exports.
    const list = unwrap(await engine.invoke("tx.list", undefined));
    assert.equal(
      list.find((t) => t.id === plain.id)?.operational.documents.length,
      0,
    );
  });
});

test("instruction: exporting twice or retrying after a failure never changes or creates a transaction", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const tx = await postDeal(engine, p, buyDeal(p));
    const vault = engine.current!;
    const listBefore = unwrap(await engine.invoke("tx.list", undefined));

    const first = unwrap(
      await engine.invoke("export.instructionPdf", { txId: tx.id }),
    );
    const second = unwrap(
      await engine.invoke("export.instructionPdf", { txId: tx.id }),
    );
    assert.equal(first.path, second.path);
    assert.equal(first.recorded, true);
    assert.equal(second.recorded, true);

    // A failed write (the exports folder is a file) fails the export…
    await rm(vault.paths.exportsDir, { recursive: true, force: true });
    await writeFile(vault.paths.exportsDir, "not a folder");
    const failed = await engine.invoke("export.instructionPdf", {
      txId: tx.id,
      language: "en",
    });
    assert.equal(failed.ok, false);
    // …and the retry from the saved record works.
    await rm(vault.paths.exportsDir, { force: true });
    await mkdir(vault.paths.exportsDir, { recursive: true });
    const retry = unwrap(
      await engine.invoke("export.instructionPdf", {
        txId: tx.id,
        language: "en",
      }),
    );
    assert.ok((await stat(retry.path)).size > 1000);

    const listAfter = unwrap(await engine.invoke("tx.list", undefined));
    assert.equal(listAfter.length, listBefore.length);
    const reread = unwrap(await engine.invoke("tx.get", { id: tx.id }));
    assert.ok(!("isDraft" in reread));
    assert.equal(reread.hash, tx.hash);
    assert.deepEqual(
      reread.operational.documents.map((d) => d.language),
      ["hy", "hy", "en"],
    );
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.events.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("instruction: a failure to record the export event does not fail the export", async () => {
  await withVault(async ({ engine }) => {
    const p = await instructionParties(engine);
    const tx = await postDeal(engine, p, buyDeal(p));
    const events = engine.current!.paths.txEventsJsonl;
    await rm(events, { force: true });
    await mkdir(events, { recursive: true }); // appending to a folder fails
    const r = unwrap(
      await engine.invoke("export.instructionPdf", { txId: tx.id }),
    );
    assert.equal(r.recorded, false);
    assert.ok((await stat(r.path)).size > 1000);
    await rm(events, { recursive: true, force: true });
    // recordEvent: false (connected workspaces record on the server) skips it.
    const skip = unwrap(
      await engine.invoke("export.instructionPdf", {
        txId: tx.id,
        recordEvent: false,
      }),
    );
    assert.equal(skip.recorded, false);
    const reread = unwrap(await engine.invoke("tx.get", { id: tx.id }));
    assert.ok(!("isDraft" in reread));
    assert.equal(reread.operational.documents.length, 0);
  });
});
