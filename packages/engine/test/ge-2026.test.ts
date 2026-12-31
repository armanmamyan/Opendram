import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import {
  packExportProfile,
  packRateRequiredQuoteCcys,
  packReferenceQuoteCcy,
  packReferenceRateSource,
  packRegulatorJsonName,
  packVatRateBpsDefault,
} from "../src/schema/pack.ts";
import { collectPackWarnings } from "../src/vault/pack-apply.ts";
import {
  approveKyc,
  expectFail,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

async function gePersonAndWallets(
  engine: Parameters<typeof approveKyc>[0],
  opts: { approved?: boolean } = {},
) {
  let person = unwrap(
    await engine.invoke("subject.upsert", {
      subject: {
        kind: "natural_person",
        displayName: "Nino Beridze",
        firstName: "Nino",
        lastName: "Beridze",
        dob: "1990-05-12",
        docType: "passport",
        docNumber: "GE1234567",
        docCountry: "GE",
        nationality: "GE",
        residency: "GE",
        address: "1 Rustaveli Ave, Tbilisi",
      },
    }),
  );
  if (opts.approved ?? true) {
    await approveKyc(engine, person.meta.id);
    person = unwrap(await engine.invoke("subject.get", { id: person.meta.id }));
  }
  const w1 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "bitcoin",
        address: "bc1qGEORGIAWALLETONE00000000000000000001",
        label: "w1",
      },
    }),
  );
  const w2 = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "tron",
        address: "TGeorgiaWalletTwo00000000000000002",
        label: "w2",
      },
    }),
  );
  return { person, w1, w2 };
}

test("GE-2026 ships NBG rules, GEL defaults, retention and travel-rule fields", async () => {
  await withVault(
    async ({ engine }) => {
      const listed = unwrap(await engine.invoke("pack.list", undefined));
      assert.ok(listed.some((p) => p.id === "GE-2026"));

      const pack = unwrap(await engine.invoke("pack.get", undefined));
      assert.equal(pack.id, "GE-2026");
      assert.equal(pack.jurisdiction, "GE");
      assert.equal(pack.timezone, "Asia/Tbilisi");
      assert.equal(pack.quoteCcy, "GEL");
      assert.equal(pack.locale, "en");
      assert.equal(pack.defaults["subject.residency"], "GE");
      // Identity data is never prefilled: the operator reads it off the document.
      assert.equal(pack.defaults["subject.nationality"], "unknown");
      assert.equal(pack.defaults["subject.docCountry"], "unknown");

      assert.equal(pack.fields["subject.dob"]?.required, true);
      assert.equal(pack.fields["subject.docType"]?.required, true);
      assert.equal(pack.fields["subject.docNumber"]?.required, true);
      assert.equal(pack.fields["subject.docCountry"]?.required, true);
      assert.equal(pack.fields["subject.address"]?.required, true);
      assert.equal(pack.fields["subject.nationality"]?.required, true);
      assert.equal(pack.fields["subject.legalName"]?.required, true);
      assert.equal(pack.fields["subject.registrationNumber"]?.required, true);
      for (const key of [
        "dob",
        "docType",
        "docNumber",
        "docCountry",
        "nationality",
      ])
        assert.deepEqual(
          pack.fields[`subject.${key}`]?.kinds,
          ["natural_person"],
          key,
        );
      for (const key of ["legalName", "registrationNumber"])
        assert.deepEqual(
          pack.fields[`subject.${key}`]?.kinds,
          ["legal_entity"],
          key,
        );
      assert.equal(pack.fields["subject.address"]?.kinds, undefined);

      assert.equal(pack.rules?.regulator?.code, "NBG");
      assert.equal(packReferenceRateSource(pack), "nbg_manual");
      assert.equal(packReferenceQuoteCcy(pack), "GEL");
      assert.equal(pack.rules?.referenceRate?.optional, true);
      assert.deepEqual(packRateRequiredQuoteCcys(pack), []);
      assert.equal(packVatRateBpsDefault(pack), 0);
      assert.deepEqual(pack.rules?.economics?.valuationCcys, ["GEL", "USD"]);
      assert.equal(pack.rules?.travelRule?.enabled, true);
      assert.equal(pack.rules?.travelRule?.enforcement, "warn");
      assert.deepEqual(pack.rules?.travelRule?.fields, [
        "originatorName",
        "originatorLedgerAddress",
        "originatorAddressOrId",
        "beneficiaryName",
        "beneficiaryLedgerAddress",
        "beneficiaryVasp",
        "selfHostedAddress",
      ]);
      assert.deepEqual(pack.rules?.travelRule?.selfHostedCheckThresholds, [
        { amount: 1000, ccy: "EUR" },
        { amount: 1000, ccy: "USD" },
        { amount: 3000, ccy: "GEL" },
      ]);
      assert.deepEqual(pack.rules?.cdd?.occasionalTxThresholds, [
        {
          amount: 1000,
          ccy: "USD",
          label: "Georgia AML/CFT Art. 11(1)(b) USD",
        },
        {
          amount: 1000,
          ccy: "EUR",
          label: "Georgia AML/CFT Art. 11(1)(b) EUR",
        },
        {
          amount: 3000,
          ccy: "GEL",
          label: "Georgia AML/CFT Art. 11(1)(b) GEL",
        },
      ]);
      assert.deepEqual(pack.rules?.retention, {
        years: 5,
        extendableToYears: 10,
      });
      assert.deepEqual(pack.rules?.riskFormIds, ["ge-cdd-high-risk"]);
      assert.equal(packExportProfile(pack), "generic");
      assert.equal(packRegulatorJsonName(pack), "ledger-export.json");

      const travelKeys = [
        "originatorName",
        "originatorAddressOrId",
        "beneficiaryName",
        "beneficiaryVasp",
        "originatorLedgerAddress",
        "beneficiaryLedgerAddress",
        "uniqueTransactionId",
        "selfHostedAddress",
        "selfHostedOwnershipAssessed",
        "originatorLei",
        "beneficiaryLei",
      ];
      for (const key of travelKeys) {
        const cf = pack.customFields.find(
          (f) => f.entity === "tx" && f.key === key,
        );
        assert.ok(cf, `missing tx custom field ${key}`);
        assert.ok(cf.label.en && cf.label.hy && cf.label.ru, `${key} labels`);
      }
      for (const key of [
        "beneficialOwner",
        "placeOfBirth",
        "purposeOfRelationship",
        "expectedMonthlyVolumeGel",
      ]) {
        const cf = pack.customFields.find(
          (f) => f.entity === "subject" && f.key === key,
        );
        assert.ok(cf, `missing subject custom field ${key}`);
        assert.equal(cf.warnIfMissing, true);
      }
      const kindsOf = (key: string) =>
        pack.customFields.find((f) => f.key === key)?.kinds;
      assert.deepEqual(kindsOf("placeOfBirth"), ["natural_person"]);
      assert.deepEqual(kindsOf("beneficialOwner"), ["legal_entity"]);
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 required subject fields block incomplete natural persons; legal entity needs name+reg", async () => {
  await withVault(
    async ({ engine }) => {
      expectFail(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "natural_person",
            displayName: "Incomplete",
          },
        }),
        "REQUIRED",
      );

      // Nationality and document country must be entered, not assumed.
      for (const field of ["nationality", "docCountry"]) {
        const res = await engine.invoke("subject.upsert", {
          subject: {
            kind: "natural_person",
            displayName: "Assumed Country",
            dob: "1988-01-01",
            docType: "id_card",
            docNumber: "01001012345",
            docCountry: "GE",
            nationality: "GE",
            address: "Tbilisi",
            [field]: undefined,
          },
        });
        expectFail(res, "REQUIRED");
        assert.equal(!res.ok && res.field, field);
      }

      const person = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "natural_person",
            displayName: "Complete Person",
            dob: "1988-01-01",
            docType: "id_card",
            docNumber: "01001012345",
            docCountry: "GE",
            nationality: "GE",
            address: "Tbilisi",
          },
        }),
      );
      assert.equal(person.meta.docCountry, "GE");
      assert.equal(person.meta.residency, "GE");

      expectFail(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "legal_entity",
            displayName: "Shell LLC",
            address: "Tbilisi",
          },
        }),
        "REQUIRED",
      );

      const entity = unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            kind: "legal_entity",
            displayName: "Open Dram GE LLC",
            legalName: "Open Dram GE LLC",
            registrationNumber: "404412345",
            address: "Tbilisi",
          },
        }),
      );
      assert.equal(entity.meta.legalName, "Open Dram GE LLC");
      assert.equal(entity.meta.registrationNumber, "404412345");
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 soft warnings: travel rule and occasional-tx thresholds never block posting", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await gePersonAndWallets(engine);
      const vault = engine.current;
      assert.ok(vault, "vault should be open");

      const sparse = txInput({
        primarySubjectId: person.meta.id,
        fromWalletId: w1.meta.id,
        toWalletId: w2.meta.id,
        quoteCcy: "USD",
        price: "100",
        qty: "15",
        notionalQuote: "1500",
        extras: {},
      });
      const warnings = collectPackWarnings(
        vault,
        "tx",
        sparse as Record<string, unknown>,
      );
      assert.ok(
        warnings.some((w) => w.id === "travelRule:originatorName"),
        "expected travel-rule soft warning",
      );
      assert.ok(
        warnings.some((w) => w.id === "occasionalTx:USD"),
        "expected USD occasional-tx soft warning",
      );

      const gelWarn = collectPackWarnings(vault, "tx", {
        ...sparse,
        quoteCcy: "GEL",
        notionalQuote: "3000.01",
        extras: {},
      });
      const gel = gelWarn.find((w) => w.id === "occasionalTx:GEL");
      assert.ok(gel, "3000.01 GEL exceeds the threshold");
      assert.match(gel.message, /above 3000 GEL/);
      assert.match(gel.message, /Art\. 11\(1\)\(b\)/);

      // The law says "exceeds": exactly the threshold does not warn.
      for (const amount of [
        { notionalQuote: "3000" },
        { notionalQuote: null, qty: "30000", price: "0.1" },
      ])
        assert.equal(
          collectPackWarnings(vault, "tx", {
            ...sparse,
            quoteCcy: "GEL",
            extras: {},
            ...amount,
          }).some((w) => w.id === "occasionalTx:GEL"),
          false,
        );

      const below = collectPackWarnings(vault, "tx", {
        ...sparse,
        quoteCcy: "GEL",
        notionalQuote: "2999.99",
        extras: { originatorName: "Alice" },
      });
      assert.equal(
        below.some((w) => w.id.startsWith("occasionalTx:")),
        false,
      );

      const posted = unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            quoteCcy: "USD",
            price: "100",
            qty: "15",
            notionalQuote: "1500",
            extras: {},
          }),
        }),
      );
      assert.equal(posted.status, "posted");
      assert.equal(posted.quoteCcy, "USD");
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 self-hosted ownership check applies strictly above each threshold", async () => {
  await withVault(
    async ({ engine }) => {
      const vault = engine.current!;
      const check = (
        quoteCcy: string,
        notionalQuote: string,
        extras: Record<string, unknown> = { selfHostedAddress: true },
      ) =>
        collectPackWarnings(
          vault,
          "tx",
          txInput({ quoteCcy, notionalQuote, extras }),
        ).find((w) => w.id === "travelRule:selfHostedOwnershipAssessed");
      for (const [ccy, at, over] of [
        ["EUR", "1000", "1000.01"],
        ["USD", "1000", "1000.01"],
        ["GEL", "3000", "3000.01"],
      ] as const) {
        assert.equal(check(ccy, at), undefined, `${at} ${ccy}`);
        const hit = check(ccy, over);
        assert.ok(hit, `${over} ${ccy}`);
        assert.doesNotMatch(hit.message, /TFR|14\(5\)|\bEU\b/);
        assert.equal(
          check(ccy, over, {
            selfHostedAddress: true,
            selfHostedOwnershipAssessed: true,
          }),
          undefined,
        );
        assert.equal(check(ccy, over, { selfHostedAddress: false }), undefined);
      }
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 optional NBG GEL rate: recording uses nbg_manual; posting never requires it", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await gePersonAndWallets(engine);

      const withoutRate = unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            quoteCcy: "GEL",
            price: "100",
            qty: "1",
          }),
        }),
      );
      assert.equal(withoutRate.status, "posted");
      assert.equal("calcRateNum" in withoutRate, false);

      const rate = await recordRate(engine, "USDT", "2026-09-02", "2.71");
      assert.equal(rate.quote, "GEL");
      assert.equal(rate.source, "nbg_manual");

      // Optional rate still snapshots when present; it must never block the post.
      const withRate = unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            direction: "sell",
            kind: "otc",
            asset: "USDT",
            qty: "50",
            price: "2.72",
            quoteCcy: "GEL",
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            network: "tron",
            txRef: "t-gel-rate",
          }),
        }),
      );
      assert.equal(withRate.status, "posted");
      assert.equal(withRate.calcRateNum, "2.71");
      assert.equal(withRate.calcRateId, rate.id);
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 ships ge-cdd-high-risk and not the Armenia form", async () => {
  await withVault(
    async ({ engine }) => {
      const forms = unwrap(await engine.invoke("riskForm.list", {}));
      assert.ok(forms.some((f) => f.id === "ge-cdd-high-risk"));
      assert.equal(
        forms.some((f) => f.id === "am-cdd-high-risk"),
        false,
      );
      const ge = forms.find((f) => f.id === "ge-cdd-high-risk")!;
      assert.match(ge.name.en ?? "", /GE/);
      assert.ok(
        ge.questions.some((q) => q.id === "nbg_designation"),
        "NBG / FMS designation question",
      );
      assert.ok(
        ge.questions.some((q) => q.id === "monthly_volume_gel"),
        "GEL volume bands",
      );
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 neutral exports: ledger-export.json, rate_num, XLSX custom columns", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await gePersonAndWallets(engine);
      unwrap(
        await engine.invoke("subject.upsert", {
          subject: {
            id: person.meta.id,
            kind: "natural_person",
            displayName: person.meta.displayName,
            firstName: "Nino",
            lastName: "Beridze",
            dob: "1990-05-12",
            docType: "passport",
            docNumber: "GE1234567",
            docCountry: "GE",
            nationality: "GE",
            residency: "GE",
            address: "1 Rustaveli Ave, Tbilisi",
            extras: {
              beneficialOwner: "Nino Beridze",
              placeOfBirth: "Tbilisi",
            },
          },
        }),
      );
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            quoteCcy: "GEL",
            price: "100",
            qty: "10",
            extras: {
              originatorName: "Nino Beridze",
              beneficiaryName: "Counterparty",
              selfHostedAddress: false,
              beneficiaryVasp: "Example VASP GE",
            },
          }),
        }),
      );

      const md = unwrap(await engine.invoke("export.md", { scope: {} }));
      const readme = await readFile(path.join(md.path, "README.md"), "utf8");
      assert.match(readme, /ledger-export\.json/);
      assert.doesNotMatch(readme, /cba-export\.json/);
      assert.doesNotMatch(readme, /suspicious.?transaction|FMS report/i);

      const json = JSON.parse(
        await readFile(path.join(md.path, "ledger-export.json"), "utf8"),
      );
      assert.ok(json.transactions[0]);
      assert.equal("rate_num" in json.transactions[0], true);
      assert.equal("cba_rate_num" in json.transactions[0], false);
      assert.ok("regulator_code" in json || "regulator_ref" in json);

      const xlsx = unwrap(await engine.invoke("export.xlsx", { scope: {} }));
      assert.ok(xlsx.path.endsWith(".xlsx"));
      // Workbook includes custom-field columns via pack.customFields.
      const pack = unwrap(await engine.invoke("pack.get", undefined));
      assert.ok(
        pack.exports.xlsx.transactions.includes("calcRateNum"),
        "GEL rate column listed for XLSX",
      );
      assert.ok(
        pack.customFields.some((f) => f.key === "originatorName"),
        "travel-rule custom fields export as extras columns",
      );

      const pdf = unwrap(await engine.invoke("export.pdf", { scope: {} }));
      assert.ok(pdf.path.endsWith(".pdf"));
    },
    { packId: "GE-2026" },
  );
});

test("GE-2026 travel-rule checks skip rows that move no crypto; orders default to GEL", async () => {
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
      assert.equal(order.meta.quoteCcy, "GEL");
    },
    { packId: "GE-2026" },
  );
});
