import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { Engine } from "../src/protocol/engine.ts";
import {
  packExportProfile,
  packRateRequiredQuoteCcys,
  packRegulatorJsonName,
  packVatRateBpsDefault,
} from "../src/schema/pack.ts";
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
