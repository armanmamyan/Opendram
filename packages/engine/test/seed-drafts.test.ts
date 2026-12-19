import { test } from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { Engine } from "../src/protocol/engine.ts";
import { SEED_IDS } from "../src/seed/desk.ts";
import { expectFail, tempDir, unwrap, withVault } from "./helpers.ts";

test("sample drafts: operator is the local account; one posts, one waits for KYC", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Sample",
        locale: "en",
        installSeed: true,
        localUser: {
          firstName: "Ani",
          lastName: "Petrosyan",
          role: "operator",
        },
      }),
    );
    const drafts = unwrap(await engine.invoke("tx.draft.list", undefined));
    const ids = drafts.map((d) => d.id).sort();
    assert.deepEqual(
      ids,
      [SEED_IDS.draftDealBuy, SEED_IDS.draftDealWalkIn].sort(),
    );
    for (const d of drafts) {
      assert.deepEqual(d.deal?.operator, { id: null, name: "Ani Petrosyan" });
      assert.ok(d.deal?.totals, "totals are computed");
    }

    // The walk-in customer has no approved KYC yet.
    expectFail(
      await engine.invoke("tx.post", { id: SEED_IDS.draftDealWalkIn }),
      "KYC_NOT_APPROVED",
    );
    const posted = unwrap(
      await engine.invoke("tx.post", { id: SEED_IDS.draftDealBuy }),
    );
    assert.equal(posted.deal?.snapshot?.operator.name, "Ani Petrosyan");
    assert.equal(posted.seed, false);

    // Removing the samples drops the unposted draft and keeps the posted deal.
    unwrap(await engine.invoke("seed.remove", undefined));
    assert.equal(
      unwrap(await engine.invoke("tx.draft.list", undefined)).length,
      0,
    );
    unwrap(await engine.invoke("tx.get", { id: SEED_IDS.draftDealBuy }));

    // Reinstalling brings back only the draft that was not posted.
    unwrap(await engine.invoke("seed.install", undefined));
    const again = unwrap(await engine.invoke("tx.draft.list", undefined));
    assert.deepEqual(
      again.map((d) => d.id),
      [SEED_IDS.draftDealWalkIn],
    );
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("sample drafts: no local account leaves the operator for the form to fill", async () => {
  await withVault(
    async ({ engine }) => {
      const drafts = unwrap(await engine.invoke("tx.draft.list", undefined));
      assert.equal(drafts.length, 2);
      for (const d of drafts)
        assert.deepEqual(d.deal?.operator, { id: null, name: "" });
    },
    { seed: true },
  );
});
