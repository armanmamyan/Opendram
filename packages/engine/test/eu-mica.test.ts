import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import ExcelJS from "exceljs";
import {
  packExportProfile,
  packRateRequiredQuoteCcys,
  packRegulatorJsonName,
  packReferenceQuoteCcy,
  packReferenceRateSource,
} from "../src/schema/pack.ts";
import { collectPackWarnings } from "../src/vault/pack-apply.ts";
import { MICA_RTS_DISCLAIMER } from "../src/exports/mica-rts.ts";
import {
  approveKyc,
  expectFail,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

async function euPersonAndWallets(
  engine: Parameters<typeof approveKyc>[0],
  opts: { kind?: "natural_person" | "legal_entity" } = {},
) {
  const kind = opts.kind ?? "natural_person";
  let person = unwrap(
    await engine.invoke("subject.upsert", {
      subject:
        kind === "legal_entity"
          ? {
              kind: "legal_entity",
              displayName: "MiCA Desk Ltd",
              legalName: "MiCA Desk Ltd",
              registrationNumber: "EU-REG-001",
              nationality: "DE",
              address: "1 Unter den Linden, Berlin",
              docNumber: "HRB12345",
              extras: { lei: "5493001KJTIIGC8Y1R12" },
            }
          : {
              kind: "natural_person",
              displayName: "Ada Lovelace",
              firstName: "Ada",
              lastName: "Lovelace",
              dob: "1815-12-10",
              nationality: "GB",
              address: "12 Square Peg, London",
              docNumber: "P1234567",
              extras: { micaClientId: "GB12345678901" },
            },
    }),
  );
  await approveKyc(engine, person.meta.id);
  person = unwrap(await engine.invoke("subject.get", { id: person.meta.id }));
  const w1 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "ethereum",
        address: "0x1111111111111111111111111111111111111111",
        label: "eu-w1",
        addressType: "non_custodial",
      },
    }),
  );
  const w2 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "ethereum",
        address: "0x2222222222222222222222222222222222222222",
        label: "eu-w2",
      },
    }),
  );
  return { person, w1, w2 };
}

test("EU-MICA-2026 pack loads with EUR defaults, retention and mica_rts export", async () => {
  await withVault(
    async ({ engine }) => {
      const listed = unwrap(await engine.invoke("pack.list", undefined));
      assert.ok(listed.some((p) => p.id === "EU-MICA-2026"));
      const meta = listed.find((p) => p.id === "EU-MICA-2026");
      assert.equal(meta?.jurisdiction, "EU");
      assert.equal(meta?.timezone, "UTC");
      assert.equal(meta?.quoteCcy, "EUR");
      assert.equal(meta?.locale, "en");

      const pack = unwrap(await engine.invoke("pack.get", undefined));
      assert.equal(pack.id, "EU-MICA-2026");
      assert.equal(pack.quoteCcy, "EUR");
      assert.equal(pack.timezone, "UTC");
      assert.equal(pack.locale, "en");
      assert.equal(pack.rules?.regulator?.code, "EU");
      assert.equal(packReferenceQuoteCcy(pack), "EUR");
      assert.equal(packReferenceRateSource(pack), "ecb_manual");
      assert.equal(pack.rules?.referenceRate?.optional, true);
      assert.deepEqual(packRateRequiredQuoteCcys(pack), []);
      assert.equal(packExportProfile(pack), "mica_rts");
      assert.equal(packRegulatorJsonName(pack), "ledger-export.json");
      assert.deepEqual(pack.rules?.retention, {
        years: 5,
        extendableToYears: 7,
      });
      assert.equal(pack.rules?.travelRule?.enabled, true);
      assert.equal(pack.rules?.travelRule?.enforcement, "warn");
      assert.deepEqual(pack.rules?.travelRule?.selfHostedCheckThresholds, [
        { amount: 1000, ccy: "EUR" },
      ]);
      // Recordable, but neither is always due, so their absence never warns.
      for (const key of [
        "originatorLei",
        "beneficiaryLei",
        "uniqueTransactionId",
      ]) {
        assert.equal(pack.rules?.travelRule?.fields?.includes(key), false, key);
        assert.ok(
          pack.customFields.some((f) => f.key === key),
          key,
        );
      }
      const lei = pack.customFields.find((f) => f.key === "lei");
      assert.equal(lei?.required, undefined);
      assert.equal(lei?.warnIfMissing, true);
      assert.deepEqual(lei?.kinds, ["legal_entity"]);
      assert.ok(pack.customFields.some((f) => f.key === "micaClientId"));
      assert.ok(pack.customFields.some((f) => f.key === "originatorName"));
      assert.deepEqual(pack.rules?.riskFormIds, ["eu-cdd-high-risk"]);

      const forms = unwrap(await engine.invoke("riskForm.list", {}));
      assert.ok(forms.some((f) => f.id === "eu-cdd-high-risk"));
      assert.equal(
        forms.some((f) => f.id === "am-cdd-high-risk"),
        false,
      );
      const euForm = forms.find((f) => f.id === "eu-cdd-high-risk")!;
      assert.ok(euForm.questions.some((q) => q.id === "nca_designation"));
      assert.ok(euForm.questions.some((q) => q.id === "monthly_volume_eur"));
    },
    { packId: "EU-MICA-2026" },
  );
});

test("EU-MICA-2026 required subject fields and soft legal-entity LEI", async () => {
  await withVault(
    async ({ engine }) => {
      const missing = await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "Incomplete",
          firstName: "In",
          lastName: "Complete",
        },
      });
      assert.equal(missing.ok, false);
      if (!missing.ok) assert.equal(missing.code, "REQUIRED");

      const person = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "natural_person",
            displayName: "Complete Person",
            firstName: "Complete",
            lastName: "Person",
            dob: "1990-01-01",
            nationality: "FR",
            address: "1 Rue de Rivoli, Paris",
            docNumber: "FR999",
          },
        }),
      );
      assert.equal(person.meta.firstName, "Complete");

      // The "unknown" default is not a nationality.
      const noNationality = await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "No Nationality",
          firstName: "No",
          lastName: "Nationality",
          dob: "1990-01-01",
          address: "Paris",
          docNumber: "FR998",
        },
      });
      expectFail(noNationality, "REQUIRED");
      assert.equal(!noNationality.ok && noNationality.field, "nationality");

      // No LEI, no personal identity data: a company still saves, with a warning.
      const noLei = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "legal_entity",
            displayName: "No LEI GmbH",
            legalName: "No LEI GmbH",
            registrationNumber: "HRB1",
            address: "Berlin",
          },
        }),
      );
      const leiWarned = (fields: Record<string, unknown>) =>
        collectPackWarnings(engine.current!, "subject", fields).some(
          (w) => w.id === "warnIfMissing:lei",
        );
      assert.equal(leiWarned(noLei.meta), true);
      assert.equal(leiWarned(person.meta), false);
      assert.ok(
        noLei.packWarnings?.some((w) => w.field === "extras.lei"),
        "the operator is told about the missing LEI",
      );
      const stored = unwrap(
        await engine.invoke("subject.get", { id: noLei.meta.id }),
      );
      assert.equal("packWarnings" in stored, false);

      const entity = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "legal_entity",
            displayName: "With LEI GmbH",
            legalName: "With LEI GmbH",
            registrationNumber: "HRB2",
            nationality: "DE",
            address: "Berlin",
            docNumber: "DE2",
            extras: { lei: "5493001KJTIIGC8Y1R12" },
          },
        }),
      );
      assert.equal(
        (entity.meta.extras as Record<string, unknown>).lei,
        "5493001KJTIIGC8Y1R12",
      );
    },
    { packId: "EU-MICA-2026" },
  );
});

test("EU-MICA-2026 TFR soft warnings never block posting; self-hosted > EUR 1000 warns", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await euPersonAndWallets(engine);
      const vault = engine.current;
      assert.ok(vault);

      const sparse = txInput({
        primarySubjectId: person.meta.id,
        fromWalletId: w1.meta.id,
        toWalletId: w2.meta.id,
        quoteCcy: "EUR",
        price: "2000.00",
        qty: "1",
        notionalQuote: "2000.00",
        extras: {
          selfHostedAddress: true,
        },
      });
      const warnings = collectPackWarnings(vault, "tx", sparse);
      assert.ok(
        warnings.some((w) => w.id === "travelRule:originatorName"),
        "missing originatorName warns",
      );
      assert.ok(
        warnings.some((w) => w.id === "travelRule:selfHostedOwnershipAssessed"),
        "self-hosted ownership above EUR 1000 warns",
      );

      const posted = unwrap(
        await engine.invoke("tx.post", {
          tx: sparse,
        }),
      );
      assert.equal(posted.status, "posted");
      assert.ok(
        posted.packWarnings?.some((w) => w.id === "travelRule:originatorName"),
        "post returns the warnings",
      );
      assert.equal(posted.quoteCcy, "EUR");

      const exact = collectPackWarnings(vault, "tx", {
        ...sparse,
        price: "1000",
        notionalQuote: "1000.00",
      });
      assert.equal(
        exact.some((w) => w.id === "travelRule:selfHostedOwnershipAssessed"),
        false,
        "exactly EUR 1000 is not above the threshold",
      );

      const below = collectPackWarnings(
        vault,
        "tx",
        txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
          quoteCcy: "EUR",
          price: "500.00",
          qty: "1",
          notionalQuote: "500.00",
          extras: { selfHostedAddress: true },
        }),
      );
      assert.equal(
        below.some((w) => w.id === "travelRule:selfHostedOwnershipAssessed"),
        false,
        "below EUR 1000 does not require ownership assessment warning",
      );

      const assessed = collectPackWarnings(
        vault,
        "tx",
        txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
          quoteCcy: "EUR",
          price: "2000.00",
          qty: "1",
          notionalQuote: "2000.00",
          extras: {
            selfHostedAddress: true,
            selfHostedOwnershipAssessed: true,
            originatorName: "Ada Lovelace",
            originatorLedgerAddress: w1.meta.address,
            originatorAddress: "12 Square Peg, London",
            originatorCountry: "GB",
            originatorDocOrBirth: "P1234567",
            originatorLei: "5493001KJTIIGC8Y1R12",
            beneficiaryName: "Counterparty",
            beneficiaryLedgerAddress: w2.meta.address,
            beneficiaryProvider: "Example CASP",
            beneficiaryLei: "5493001KJTIIGC8Y1R12",
            originatorVerified: true,
            uniqueTransactionId: "tfr-1",
          },
        }),
      );
      assert.deepEqual(
        assessed.filter((w) => w.field.startsWith("extras.")).map((w) => w.id),
        [],
      );
    },
    { packId: "EU-MICA-2026" },
  );
});

test("EU-MICA-2026 optional EUR reference rate is never required to post", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await euPersonAndWallets(engine);
      // Stablecoin buy in EUR with no daily rate recorded — must still post.
      const posted = unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            asset: "USDC",
            quoteCcy: "EUR",
            price: "0.92",
            qty: "100",
            notionalQuote: "92.00",
          }),
        }),
      );
      assert.equal(posted.status, "posted");
      assert.equal(posted.calcRateNum ?? null, null);

      // Manual ECB rate can still be recorded when the desk wants one.
      await recordRate(engine, "USDC", "2026-09-02", "0.920000");
      const withRate = unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            asset: "USDC",
            quoteCcy: "EUR",
            price: "0.92",
            qty: "50",
            notionalQuote: "46.00",
            bookedAt: "2026-09-02T13:51:00Z",
          }),
        }),
      );
      assert.equal(withRate.calcRateNum, "0.920000");
    },
    { packId: "EU-MICA-2026" },
  );
});

test("EU-MICA-2026 mica_rts XLSX has Table 2/3/4 sheets and UTC ISO timestamps", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await euPersonAndWallets(engine);
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            quoteCcy: "EUR",
            price: "42850.00",
            qty: "0.015",
            onChain: true,
            txRef: `0x${"ab".repeat(32)}`,
            bookedAt: "2026-09-02T13:50:00+04:00",
          }),
        }),
      );

      const result = unwrap(await engine.invoke("export.xlsx", { scope: {} }));
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.readFile(result.path);
      const names = wb.worksheets.map((w) => w.name);
      assert.ok(names.includes("Orders"), "Table 2 Orders sheet");
      assert.ok(names.includes("Transactions"), "Table 3 Transactions sheet");
      assert.ok(names.includes("On-chain"), "Table 4 On-chain sheet");

      const manifest = wb.getWorksheet("Manifest")!;
      const manifestText = [...(manifest.getRows(1, 40) ?? [])]
        .map((r) => String(r.getCell(2).value ?? ""))
        .join("\n");
      assert.match(manifestText, /mica_rts|2025\/1140|best-effort/i);
      assert.ok(
        manifestText.includes("2025/1140") ||
          manifestText.includes(MICA_RTS_DISCLAIMER.slice(0, 40)),
      );

      const txSheet = wb.getWorksheet("Transactions")!;
      const txHeaders = txSheet.getRow(1).values as (string | undefined)[];
      for (const name of [
        "transactionStatus",
        "transactionRecordNumber",
        "tradingDateTime",
        "cryptoAssetIdentificationCode",
        "priceCurrency",
      ]) {
        assert.ok(txHeaders.includes(name), `Table 3 column ${name} missing`);
      }
      const tradingIdx = txHeaders.findIndex((h) => h === "tradingDateTime");
      assert.ok(tradingIdx > 0);
      const trading = String(txSheet.getRow(2).getCell(tradingIdx).value);
      assert.match(
        trading,
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/,
        "Table 3 tradingDateTime is UTC with six fractional digits",
      );

      const onChain = wb.getWorksheet("On-chain")!;
      const onHeaders = onChain.getRow(1).values as (string | undefined)[];
      for (const name of [
        "transactionHash",
        "from",
        "to",
        "timestamp",
        "networkFee",
        "currency",
      ]) {
        assert.ok(onHeaders.includes(name), `Table 4 column ${name} missing`);
      }
      const tsIdx = onHeaders.findIndex((h) => h === "timestamp");
      assert.equal(
        onChain.getRow(2).getCell(tsIdx).value || "",
        "",
        "block creation time is not held, so it stays blank",
      );
      const hashIdx = onHeaders.findIndex((h) => h === "transactionHash");
      assert.equal(
        onChain.getRow(2).getCell(hashIdx).value,
        `0x${"ab".repeat(32)}`,
      );

      const orders = wb.getWorksheet("Orders")!;
      const orderHeaders = orders.getRow(1).values as (string | undefined)[];
      assert.ok(orderHeaders.includes("dateAndTime"));
      assert.ok(orderHeaders.includes("buySellIndicator"));
      assert.ok(orderHeaders.includes("cryptoAssetIdentificationCode"));

      const md = unwrap(await engine.invoke("export.md", { scope: {} }));
      const readme = await readFile(path.join(md.path, "README.md"), "utf8");
      assert.match(readme, /ledger-export\.json/);
      assert.match(readme, /2025\/1140|best-effort/i);
      const json = JSON.parse(
        await readFile(path.join(md.path, "ledger-export.json"), "utf8"),
      );
      assert.ok(json.transactions[0]);
      assert.equal("cba_rate_num" in json.transactions[0], false);

      const pdf = unwrap(await engine.invoke("export.pdf", { scope: {} }));
      assert.ok(pdf.path.endsWith(".pdf"));
    },
    { packId: "EU-MICA-2026" },
  );
});

test("EU-MICA-2026 travel-rule checks skip rows that move no crypto; orders default to EUR", async () => {
  await withVault(
    async ({ engine }) => {
      const travel = (over: Record<string, unknown>) =>
        collectPackWarnings(
          engine.current!,
          "tx",
          txInput({
            quoteCcy: "EUR",
            notionalQuote: "5000",
            extras: { selfHostedAddress: true },
            ...over,
          }),
        ).filter((w) => w.id.startsWith("travelRule:")).length;
      assert.ok(travel({}) > 0);
      assert.ok(travel({ direction: "transfer_out", kind: "transfer" }) > 0);
      for (const direction of ["fee", "adjustment", "consultancy"])
        assert.equal(travel({ direction }), 0, direction);
      assert.equal(travel({ kind: "internal" }), 0, "internal");

      const company = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "legal_entity",
            displayName: "Order LLC",
            legalName: "Order LLC",
            registrationNumber: "1",
            address: "Main street 1",
          },
        }),
      );
      const order = unwrap(
        await engine.invoke("order.create", {
          subjectId: company.meta.id,
          side: "buy",
          asset: "BTC",
          qty: "1",
        }),
      );
      assert.equal(order.meta.quoteCcy, "EUR");
    },
    { packId: "EU-MICA-2026" },
  );
});
