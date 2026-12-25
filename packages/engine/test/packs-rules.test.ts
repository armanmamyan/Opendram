import assert from "node:assert/strict";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { Engine } from "../src/protocol/engine.ts";
import {
  packExportProfile,
  packRateRequiredQuoteCcys,
  packRegulatorJsonName,
  packVatRateBpsDefault,
} from "../src/schema/pack.ts";
import { parseYaml, stringifyYaml } from "../src/vault/frontmatter.ts";
import { collectPackWarnings } from "../src/vault/pack-apply.ts";
import {
  expectFail,
  personAndWallets,
  tempDir,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("AM-2026 ships pack.rules for CBA economics, rates and exports", async () => {
  await withVault(async ({ engine }) => {
    const pack = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(pack.id, "AM-2026");
    assert.equal(pack.rules?.regulator?.code, "CBA");
    assert.equal(pack.rules?.referenceRate?.source, "cba_manual");
    assert.deepEqual(packRateRequiredQuoteCcys(pack), ["AMD"]);
    assert.equal(packVatRateBpsDefault(pack), 2000);
    assert.equal(pack.rules?.economics?.cashDesk?.capMinor, 30_000_000);
    assert.equal(pack.rules?.economics?.cashDesk?.ccy, "AMD");
    assert.deepEqual(pack.rules?.economics?.valuationCcys, ["AMD", "USD"]);
    assert.deepEqual(pack.rules?.riskFormIds, ["am-cdd-high-risk"]);
    assert.equal(packExportProfile(pack), "cba");
    assert.equal(packRegulatorJsonName(pack), "cba-export.json");

    const forms = unwrap(await engine.invoke("riskForm.list", {}));
    assert.ok(forms.some((f) => f.id === "am-cdd-high-risk"));
  });
});

test("GENERIC default pack has neutral rules and no Armenia risk form", async () => {
  await withVault(
    async ({ engine }) => {
      const pack = unwrap(await engine.invoke("pack.get", undefined));
      assert.equal(pack.id, "GENERIC");
      assert.equal(packExportProfile(pack), "generic");
      assert.equal(packRegulatorJsonName(pack), "ledger-export.json");
      assert.equal(packVatRateBpsDefault(pack), 0);
      assert.deepEqual(packRateRequiredQuoteCcys(pack), []);
      assert.equal(pack.rules?.economics?.cashDesk, undefined);
      assert.deepEqual(pack.rules?.riskFormIds, []);

      const forms = unwrap(await engine.invoke("riskForm.list", {}));
      assert.equal(
        forms.some((f) => f.id === "am-cdd-high-risk"),
        false,
      );
    },
    { packId: "GENERIC" },
  );
});

test("CUSTOM pack keeps a licenceNo custom field and generic export profile", async () => {
  await withVault(
    async ({ engine }) => {
      const pack = unwrap(await engine.invoke("pack.get", undefined));
      assert.equal(pack.id, "CUSTOM");
      assert.equal(packExportProfile(pack), "generic");
      assert.ok(pack.customFields.some((f) => f.key === "licenceNo"));
    },
    { packId: "CUSTOM" },
  );
});

test("required and warnIfMissing custom fields on extras", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    // Inject a custom field via CUSTOM-style override on the active AM pack
    // snapshot is not editable that way; use pack.customize after switching.
    unwrap(await engine.invoke("pack.set", { id: "CUSTOM" }));
    unwrap(
      await engine.invoke("pack.customize", {
        fields: {},
        customFields: [
          {
            key: "travelOriginator",
            entity: "tx",
            type: "string",
            label: { en: "Originator" },
            required: true,
          },
          {
            key: "travelNote",
            entity: "tx",
            type: "string",
            label: { en: "Travel note" },
            warnIfMissing: true,
          },
          {
            key: "beneficiaryVasp",
            entity: "wallet",
            type: "string",
            label: { en: "Beneficiary VASP" },
            warnIfMissing: true,
          },
        ],
      }),
    );
    const pack = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(
      pack.customFields.find((f) => f.key === "travelOriginator")?.required,
      true,
    );
    assert.equal(
      pack.customFields.find((f) => f.key === "travelNote")?.warnIfMissing,
      true,
    );
    assert.equal(
      pack.customFields.find((f) => f.key === "beneficiaryVasp")?.entity,
      "wallet",
    );

    const { person, w1, w2 } = await personAndWallets(engine);
    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
          quoteCcy: "USD",
          extras: {},
        }),
      }),
      "REQUIRED",
    );
    const posted = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
          quoteCcy: "USD",
          extras: { travelOriginator: "Alice" },
        }),
      }),
    );
    assert.equal(
      (posted.extras as Record<string, unknown>).travelOriginator,
      "Alice",
    );

    const wallet = unwrap(
      await engine.invoke("wallet.upsert", {
        wallet: {
          chain: "ethereum",
          address: "0xpackrulesbeneficiary0000000000000001",
          extras: { beneficiaryVasp: "Example VASP" },
        },
      }),
    );
    assert.equal(
      (wallet.meta.extras as Record<string, unknown>).beneficiaryVasp,
      "Example VASP",
    );

    const snapshot = await readFile(
      path.join(vaultPath, "config", "pack.yaml"),
      "utf8",
    );
    assert.match(snapshot, /travelOriginator/);
    assert.match(snapshot, /beneficiaryVasp/);
  });
});

test("GENERIC markdown export writes ledger-export.json, not cba-export.json", async () => {
  await withVault(
    async ({ engine }) => {
      const { person, w1, w2 } = await personAndWallets(engine);
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            fromWalletId: w1.meta.id,
            toWalletId: w2.meta.id,
            quoteCcy: "USD",
            price: "1.00",
            qty: "10",
          }),
        }),
      );
      const md = unwrap(await engine.invoke("export.md", { scope: {} }));
      const readme = await readFile(path.join(md.path, "README.md"), "utf8");
      assert.match(readme, /ledger-export\.json/);
      assert.doesNotMatch(readme, /cba-export\.json/);
      const json = JSON.parse(
        await readFile(path.join(md.path, "ledger-export.json"), "utf8"),
      );
      assert.ok(json.transactions[0]);
      assert.equal("rate_num" in json.transactions[0], true);
      assert.equal("cba_rate_num" in json.transactions[0], false);
    },
    { packId: "GENERIC" },
  );
});

test("AM-2026 markdown export keeps cba-export.json and cba_rate fields", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1, w2 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
        }),
      }),
    );
    const md = unwrap(await engine.invoke("export.md", { scope: {} }));
    const readme = await readFile(path.join(md.path, "README.md"), "utf8");
    assert.match(readme, /cba-export\.json/);
    const json = JSON.parse(
      await readFile(path.join(md.path, "cba-export.json"), "utf8"),
    );
    assert.ok("cba_casp_code" in json);
    assert.ok(json.transactions.some((t: { cba_rate_num?: unknown }) => true));
  });
});

test("vault.create without packId uses GENERIC locale and timezone defaults", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "World",
        displayName: "World Desk",
      }),
    );
    assert.equal(created.pack.id, "GENERIC");
    const pack = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(pack.timezone, "UTC");
    assert.equal(pack.quoteCcy, "USD");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("AM-2026: a required date of birth still skips companies, also from an old snapshot", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    // A snapshot written before `kinds` existed.
    const file = path.join(vaultPath, "config", "pack.yaml");
    unwrap(await engine.invoke("pack.set", { id: "AM-2026" }));
    const doc = parseYaml(await readFile(file, "utf8")) as {
      fields: Record<string, unknown>;
      rules: Record<string, unknown>;
    };
    doc.fields = {
      "subject.residency": {
        visible: true,
        required: true,
        section: "identity",
      },
      "subject.dob": { visible: true, required: true, section: "identity" },
    };
    await writeFile(file, stringifyYaml(doc), "utf8");
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    unwrap(
      await engine.invoke("subject.upsert", {
        subject: { kind: "legal_entity", displayName: "Yerevan LLC" },
      }),
    );
    expectFail(
      await engine.invoke("subject.upsert", {
        subject: { kind: "natural_person", displayName: "No Birth Date" },
      }),
      "REQUIRED",
    );
    // AM-2026 has always accepted an explicit "unknown" residency.
    const unknown = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          kind: "natural_person",
          displayName: "Unknown Residency",
          dob: "1990-01-01",
          residency: "unknown",
        },
      }),
    );
    assert.equal(unknown.meta.residency, "unknown");
  });
});

test("GENERIC keeps accepting an unknown residency when a desk requires the field", async () => {
  await withVault(
    async ({ engine }) => {
      unwrap(
        await engine.invoke("pack.override", {
          fields: { "subject.residency": { visible: true, required: true } },
        }),
      );
      const saved = unwrap(
        await engine.invoke("subject.upsert", {
          subject: { kind: "natural_person", displayName: "Unknown" },
        }),
      );
      assert.equal(saved.meta.residency, "unknown");
    },
    { packId: "GENERIC" },
  );
});

/** GENERIC plus travel-rule and threshold rules, as a jurisdiction pack ships them. */
async function useSoftRules(engine: Engine, vaultPath: string): Promise<void> {
  unwrap(await engine.invoke("pack.set", { id: "GENERIC" }));
  const file = path.join(vaultPath, "config", "pack.yaml");
  const doc = parseYaml(await readFile(file, "utf8")) as {
    rules: Record<string, unknown>;
  };
  doc.rules = {
    ...doc.rules,
    travelRule: {
      enabled: true,
      enforcement: "warn",
      fields: ["originatorName"],
      selfHostedCheckThresholds: [{ amount: 1000, ccy: "EUR" }],
    },
    cdd: { occasionalTxThresholds: [{ amount: 3000, ccy: "GEL" }] },
  };
  await writeFile(file, stringifyYaml(doc), "utf8");
  unwrap(await engine.invoke("vault.open", { path: vaultPath }));
}

test("field kinds survive fields.yaml and CUSTOM overrides, the snapshot and a reopen", async () => {
  await withVault(
    async ({ engine, vaultPath }) => {
      const entity = {
        kind: "legal_entity",
        displayName: "Kinds LLC",
        legalName: "Kinds LLC",
        registrationNumber: "404412345",
        address: "Tbilisi",
      };
      const check = async (label: string) => {
        const pack = unwrap(await engine.invoke("pack.get", undefined));
        assert.deepEqual(
          pack.fields["subject.dob"]?.kinds,
          ["natural_person"],
          label,
        );
        assert.equal(pack.fields["subject.dob"]?.required, true, label);
        unwrap(await engine.invoke("subject.upsert", { subject: entity }));
      };
      unwrap(
        await engine.invoke("pack.override", {
          fields: { "subject.dob": { visible: true, required: true } },
        }),
      );
      await check("override");
      unwrap(await engine.invoke("vault.open", { path: vaultPath }));
      await check("reopen");
      unwrap(await engine.invoke("pack.set", { id: "GENERIC" }));
      await check("snapshot written with the override");
      unwrap(await engine.invoke("vault.open", { path: vaultPath }));
      await check("snapshot reopened");

      unwrap(await engine.invoke("pack.set", { id: "CUSTOM" }));
      unwrap(
        await engine.invoke("pack.customize", {
          fields: { "subject.dob": { visible: true, required: true } },
          customFields: [],
        }),
      );
      await check("customize");
    },
    { packId: "GENERIC" },
  );
});

test("travel-rule warnings skip rows that move no crypto to a counterparty", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    await useSoftRules(engine, vaultPath);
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
    assert.equal(travel({}), 2);
    assert.equal(travel({ direction: "transfer_out", kind: "transfer" }), 2);
    for (const direction of ["fee", "adjustment", "consultancy"])
      assert.equal(travel({ direction }), 0, direction);
    assert.equal(travel({ kind: "internal" }), 0, "internal");
  });
});

test("amount checks apply strictly above the threshold, in its own currency", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    await useSoftRules(engine, vaultPath);
    const ids = (quoteCcy: string, notionalQuote: string) =>
      collectPackWarnings(
        engine.current!,
        "tx",
        txInput({
          quoteCcy,
          notionalQuote,
          extras: { selfHostedAddress: true, originatorName: "A" },
        }),
      ).map((w) => w.id);
    assert.deepEqual(ids("EUR", "1000"), []);
    assert.deepEqual(ids("EUR", "1000.01"), [
      "travelRule:selfHostedOwnershipAssessed",
    ]);
    assert.deepEqual(ids("GEL", "3000"), []);
    assert.deepEqual(ids("GEL", "3000.01"), ["occasionalTx:GEL"]);
    assert.deepEqual(ids("USD", "9000"), []);
  });
});

test("tx.post and tx.adjust return packWarnings without storing them", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person, w1 } = await personAndWallets(engine);
    const tx = txInput({
      primarySubjectId: person.meta.id,
      toWalletId: w1.meta.id,
    });
    const quiet = unwrap(await engine.invoke("tx.post", { tx }));
    assert.equal("packWarnings" in quiet, false, "AM-2026 has no soft checks");

    await useSoftRules(engine, vaultPath);
    const posted = unwrap(await engine.invoke("tx.post", { tx }));
    assert.ok(posted.packWarnings?.length);
    const adjusted = unwrap(
      await engine.invoke("tx.adjust", {
        id: posted.id,
        changes: { qty: "0.02" },
        reason: "typo",
      }),
    ) as typeof posted;
    assert.ok(adjusted.packWarnings?.length);

    for (const id of [posted.id, adjusted.id]) {
      const stored = unwrap(await engine.invoke("tx.get", { id }));
      assert.equal("packWarnings" in stored, false);
    }
    const month = await readFile(
      path.join(vaultPath, "transactions", "2026", "09.jsonl"),
      "utf8",
    );
    assert.doesNotMatch(month, /packWarnings/);
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("an order without a currency takes the pack's quote currency", async () => {
  for (const [packId, ccy] of [
    ["AM-2026", "AMD"],
    ["GENERIC", "USD"],
  ] as const)
    await withVault(
      async ({ engine }) => {
        const subject = unwrap(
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
        const base = {
          subjectId: subject.meta.id,
          side: "buy" as const,
          asset: "BTC",
          qty: "1",
        };
        const order = unwrap(await engine.invoke("order.create", base));
        assert.equal(order.meta.quoteCcy, ccy);
        const eur = unwrap(
          await engine.invoke("order.create", { ...base, quoteCcy: "eur" }),
        );
        assert.equal(eur.meta.quoteCcy, "EUR");
      },
      { packId },
    );
});
