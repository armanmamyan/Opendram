import assert from "node:assert/strict";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import ExcelJS from "exceljs";
import { personAndWallets, txInput, unwrap, withVault } from "./helpers.ts";

test("XLSX export has Subjects, Wallets, Transactions, Links sheets with rows", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1 } = await personAndWallets(engine);
      unwrap(
        await engine.invoke("link.subjectWallet.set", {
          subjectId: person.meta.id,
          walletId: w1.meta.id,
        }),
      );
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            toWalletId: w1.meta.id,
          }),
        }),
      );

      const result = unwrap(await engine.invoke("export.xlsx", { scope: {} }));
      assert.ok(result.path.endsWith(".xlsx"));
      assert.equal(
        result.rows.transactions,
        1,
        "seed rows excluded by default",
      );

      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(result.path);
      assert.deepEqual(
        wb.worksheets.map((w) => w.name),
        [
          "Manifest",
          "Subjects",
          "Wallets",
          "Transactions",
          "Links",
          "KYT",
          "Risk",
          "Orders",
        ],
      );
      assert.equal(wb.getWorksheet("Subjects")!.rowCount, 2);
      assert.equal(wb.getWorksheet("Transactions")!.rowCount, 2);
      const txSheet = wb.getWorksheet("Transactions")!;
      const headers = txSheet.getRow(1).values as (string | undefined)[];
      const qtyIdx = headers.findIndex((h) => h === "qty");
      assert.ok(qtyIdx > 0);
      assert.equal(
        typeof txSheet.getRow(2).getCell(qtyIdx).value,
        "string",
        "money stays a string",
      );

      const withSeed = unwrap(
        await engine.invoke("export.xlsx", { scope: { includeSeed: true } }),
      );
      assert.equal(withSeed.rows.transactions, 9);
    },
    { seed: true },
  );
});

test("PDF and Markdown exports land in exports/ and mention the org", async () => {
  await withVault(
    async ({ engine, vaultPath }) => {
      const pdf = unwrap(
        await engine.invoke("export.pdf", { scope: { includeSeed: true } }),
      );
      const size = (await stat(pdf.path)).size;
      assert.ok(size > 10_000, `pdf too small: ${size}`);
      const head = await readFile(pdf.path);
      assert.equal(head.subarray(0, 4).toString(), "%PDF");

      const md = unwrap(
        await engine.invoke("export.md", { scope: { includeSeed: true } }),
      );
      const files = await readdir(md.path);
      assert.deepEqual(files.sort(), [
        "README.md",
        "cba-export.json",
        "links.md",
        "risk.md",
        "subjects.md",
        "transactions.md",
        "wallets.md",
      ]);
      const subjects = await readFile(
        path.join(md.path, "subjects.md"),
        "utf8",
      );
      assert.match(subjects, /Test Desk/);
      assert.match(subjects, /Դավիթ Օրինակյան/);

      const exportsDir = await readdir(path.join(vaultPath, "exports"));
      assert.equal(exportsDir.length, 2);
    },
    { seed: true },
  );
});

test("exports carry the CBA manifest and §14 data shape", async () => {
  await withVault(
    async ({ engine, vaultPath }) => {
      const vaultYaml = await readFile(
        path.join(vaultPath, "vault.yaml"),
        "utf8",
      );
      const vaultId = /vaultId: (\S+)/.exec(vaultYaml)?.[1];
      assert.ok(vaultId);

      const xlsx = unwrap(
        await engine.invoke("export.xlsx", { scope: { includeSeed: true } }),
      );
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(xlsx.path);

      const manifest = new Map<string, unknown>();
      for (const row of wb.getWorksheet("Manifest")!.getRows(2, 50) ?? [])
        manifest.set(
          String(row.getCell(1).value).toLowerCase(),
          row.getCell(2).value,
        );
      assert.equal(manifest.get("casp_id"), vaultId);
      assert.match(
        String(manifest.get("generated_at")),
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        "generated_at is UTC ISO-8601 with milliseconds",
      );
      assert.match(String(manifest.get("head_hash")), /^sha256:[0-9a-f]{64}$/);
      assert.equal(manifest.get("entry_seq_from"), 1);
      assert.equal(manifest.get("entry_seq_to"), 8);

      const txSheet = wb.getWorksheet("Transactions")!;
      const headers = txSheet.getRow(1).values as (string | undefined)[];
      const col = (name: string) => {
        const idx = headers.findIndex((h) => h === name);
        assert.ok(idx > 0, `column ${name} missing`);
        return idx;
      };
      for (const name of [
        "price",
        "notionalQuote",
        "settlement",
        "feeMinor",
        "feeAsset",
        "feeType",
        "feeAmountMinor",
        "vatAmountMinor",
        "providedAsset",
        "providedAmountMinor",
        "providedRail",
      ])
        col(name);
      const [iTxid, iMinor, iDec, iOcc, iDir, iBooked] = [
        col("txid"),
        col("amountMinor"),
        col("assetDecimals"),
        col("occurredAtUtc"),
        col("directionCba"),
        col("bookedAt"),
      ];
      let checked = 0;
      for (const row of txSheet.getRows(2, txSheet.rowCount) ?? []) {
        if (row.getCell(iTxid).value !== "sample-btc-0007") continue;
        checked++;
        assert.equal(row.getCell(iMinor).value, "200000", "0.002 BTC → minor");
        assert.equal(row.getCell(iDec).value, 8);
        assert.equal(
          row.getCell(iOcc).value,
          new Date(String(row.getCell(iBooked).value)).toISOString(),
          "occurredAtUtc is bookedAt in UTC with milliseconds",
        );
        assert.equal(row.getCell(iDir).value, "in");
      }
      assert.equal(checked, 1, "seed tx sample-btc-0007 present");

      const subjSheet = wb.getWorksheet("Subjects")!;
      const sHeaders = subjSheet.getRow(1).values as (string | undefined)[];
      const iKycCba = sHeaders.findIndex((h) => h === "kycStatusCba");
      const iRes3 = sHeaders.findIndex((h) => h === "residencyIso3");
      assert.ok(iKycCba > 0 && iRes3 > 0);
      const subjRows = subjSheet.getRows(2, subjSheet.rowCount - 1) ?? [];
      const approved = subjRows.filter(
        (r) => r.getCell(iKycCba).value === "approved",
      );
      assert.ok(approved.length >= 1, "verified subject maps to approved");
      const iso3Values = subjRows.map((r) => String(r.getCell(iRes3).value));
      assert.ok(iso3Values.includes("ARM"), "AM maps to ARM");
      for (const v of iso3Values)
        assert.match(v, /^([A-Z]{3}|unknown)$/, "no alpha-2 leaks");

      const md = unwrap(
        await engine.invoke("export.md", { scope: { includeSeed: true } }),
      );
      const cba = JSON.parse(
        await readFile(path.join(md.path, "cba-export.json"), "utf8"),
      ) as {
        casp_id: string;
        head_hash: string;
        customers: { current_kyc_status: string }[];
        applicants: unknown[];
        transactions: {
          txid: string | null;
          amount_minor: string | null;
          decimals: number | null;
          direction: string;
          occurred_at: string;
          fee_minor: string | number | null;
          fee_asset: string | null;
          fee_type: string | null;
          vat_amount_minor: number | null;
        }[];
      };
      assert.equal(cba.casp_id, vaultId);
      assert.match(cba.head_hash, /^sha256:[0-9a-f]{64}$/);
      assert.equal(cba.customers.length, 3);
      assert.deepEqual(cba.applicants, []);
      const t7 = cba.transactions.find((t) => t.txid === "sample-btc-0007");
      assert.ok(t7);
      assert.equal(t7.amount_minor, "200000");
      assert.equal(t7.decimals, 8);
      assert.equal(t7.direction, "in");
      assert.match(t7.occurred_at, /Z$/);
      assert.equal(t7.fee_asset, null);
      const custody = cba.transactions.find((t) => t.fee_type === "custody");
      assert.ok(custody);
      assert.equal(custody.fee_asset, "AMD");
      assert.equal(custody.fee_minor, "1500000");
      assert.equal(custody.vat_amount_minor, 300000);

      const { pdfEconomicsLabels } = await import("../src/exports/pdf.ts");
      for (const label of [
        "price",
        "notional",
        "settlement",
        "fee_asset",
        "provided_rail",
        "vat_amount_minor",
      ])
        assert.ok(
          pdfEconomicsLabels().includes(label),
          `pdf columns missing ${label}`,
        );
      const pdf = unwrap(
        await engine.invoke("export.pdf", { scope: { includeSeed: true } }),
      );
      const pdfStat = await readFile(pdf.path);
      assert.ok(pdfStat.length > 1000);

      const mdTx = await readFile(
        path.join(md.path, "transactions.md"),
        "utf8",
      );
      for (const label of [
        "fee_asset",
        "fee_type",
        "provided_rail",
        "vat_amount_minor",
        "notional",
        "settlement",
      ])
        assert.ok(mdTx.includes(label), `markdown missing ${label}`);
    },
    { seed: true },
  );
});

test("attaching a file copies it, hashes it, and leaves KYC status alone", async () => {
  await withVault(async ({ engine, dir }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    assert.equal(person.meta.kycStatus, "not_started");
    const src = path.join(dir, "passport.pdf");
    await writeFile(src, "%PDF-1.4 fake passport");
    const entry = unwrap(
      await engine.invoke("subject.attachFile", {
        subjectId: person.meta.id,
        path: src,
        kind: "id_front",
      }),
    );
    assert.equal(entry.name, "passport.pdf");
    assert.equal(entry.size, 22);
    assert.match(entry.sha256, /^[0-9a-f]{64}$/);
    const stored = unwrap(
      await engine.invoke("subject.files.path", {
        subjectId: person.meta.id,
        fileId: entry.id,
      }),
    );
    assert.ok(stored.path.endsWith(".pdf"));
    assert.equal(
      unwrap(await engine.invoke("subject.get", { id: person.meta.id })).meta
        .kycStatus,
      "not_started",
    );
    assert.equal(
      unwrap(
        await engine.invoke("subject.files.list", {
          subjectId: person.meta.id,
        }),
      ).length,
      1,
    );
  });
});
