import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { personAndWallets, txInput, unwrap, withVault } from "./helpers.ts";

/** 1×1 transparent PNG. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function onePagePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.addPage([200, 200]);
  doc.addPage([200, 200]);
  return doc.save();
}

test("export scope: one transaction pulls in its user, wallet and KYT rows", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    const a = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({ primarySubjectId: person.meta.id, txRef: "t-2" }),
      }),
    );
    unwrap(
      await engine.invoke("kyt.record", {
        txId: a.id,
        factor: "Mixer",
        severity: "high",
      }),
    );
    const res = unwrap(
      await engine.invoke("export.xlsx", { scope: { txIds: [a.id] } }),
    );
    assert.deepEqual(res.rows, {
      subjects: 1,
      wallets: 1,
      transactions: 1,
      links: 2,
    });
    const md = unwrap(
      await engine.invoke("export.md", { scope: { txIds: [a.id] } }),
    );
    const risk = await readFile(path.join(md.path, "risk.md"), "utf8");
    assert.match(risk, /Mixer/);
    const userOnly = unwrap(
      await engine.invoke("export.pdf", {
        scope: { subjectId: person.meta.id },
      }),
    );
    assert.equal(userOnly.rows.transactions, 2);
  });
});

test("dossier: photos embedded, PDFs appended unchanged, other files listed", async () => {
  await withVault(async ({ engine, dir }) => {
    const { person } = await personAndWallets(engine);
    const id = person.meta.id;
    await writeFile(path.join(dir, "selfie.png"), PNG);
    await writeFile(path.join(dir, "contract.pdf"), await onePagePdf());
    await writeFile(path.join(dir, "notes.txt"), "plain text");
    const selfie = unwrap(
      await engine.invoke("subject.attachFile", {
        subjectId: id,
        path: path.join(dir, "selfie.png"),
        kind: "selfie",
      }),
    );
    const contract = unwrap(
      await engine.invoke("subject.attachFile", {
        subjectId: id,
        path: path.join(dir, "contract.pdf"),
        kind: "contract",
      }),
    );
    const notes = unwrap(
      await engine.invoke("subject.attachFile", {
        subjectId: id,
        path: path.join(dir, "notes.txt"),
      }),
    );
    unwrap(
      await engine.invoke("tx.post", { tx: txInput({ primarySubjectId: id }) }),
    );
    const out = unwrap(
      await engine.invoke("export.dossierPdf", {
        subjectId: id,
        sections: [
          "profile",
          "kyc",
          "risk",
          "transactions",
          "kyt",
          "documents",
        ],
        fileIds: [selfie.id, contract.id, notes.id],
      }),
    );
    assert.equal(out.images, 1);
    assert.equal(out.appendedPdfs, 1);
    assert.deepEqual(
      out.skipped.map((x) => x.name),
      ["notes.txt"],
    );
    assert.match(path.basename(out.path), /^dossier-1-\d{8}-\d{6}\.pdf$/);
    const pdf = await PDFDocument.load(await readFile(out.path));
    assert.equal(pdf.getPageCount(), out.pages);
    // main pages + 1 photo page + 2 appended pages
    assert.ok(out.pages >= 4);
    const lastTwo = pdf.getPages().slice(-2);
    assert.deepEqual(
      lastTwo.map((p) => p.getWidth()),
      [200, 200],
    );
  });
});
