import assert from "node:assert/strict";
import { readFile, writeFile, cp, rm } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { Engine } from "../src/protocol/engine.ts";
import { SCHEMA_VERSION } from "../src/schema/enums.ts";
import {
  expectFail,
  personAndWallets,
  tempDir,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("a new vault defaults to the GENERIC pack", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Default",
        displayName: "Default Desk",
        locale: "en",
      }),
    );
    const result = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(result.id, "GENERIC");
    assert.equal(result.rules?.exports?.profile, "generic");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("withVault fixtures keep AM-2026 for Armenia regression", async () => {
  await withVault(async ({ engine }) => {
    const result = unwrap(await engine.invoke("pack.get", undefined));
    assert.equal(result.id, "AM-2026");
    assert.equal(result.rules?.exports?.profile, "cba");
    assert.equal(result.rules?.economics?.vatRateBpsDefault, 2000);
  });
});

test("post tx → links exist both ways", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1, w2 } = await personAndWallets(engine);
    const tx = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
        }),
      }),
    );
    assert.equal(tx.status, "posted");
    assert.equal(tx.notionalQuote, "642.75");
    assert.equal(tx.localNo, 1);

    const bySubject = unwrap(
      await engine.invoke("tx.list", { subjectId: person.meta.id }),
    );
    assert.deepEqual(
      bySubject.map((t) => t.id),
      [tx.id],
    );
    const byW1 = unwrap(
      await engine.invoke("tx.list", { walletId: w1.meta.id }),
    );
    const byW2 = unwrap(
      await engine.invoke("tx.list", { walletId: w2.meta.id }),
    );
    assert.deepEqual(
      byW1.map((t) => t.id),
      [tx.id],
    );
    assert.deepEqual(
      byW2.map((t) => t.id),
      [tx.id],
    );

    const got = unwrap(await engine.invoke("tx.get", { id: tx.id }));
    assert.equal(
      (got as { primarySubjectName: string }).primarySubjectName,
      "Test Person",
    );
  });
});

test("two wallets on one subject; list by wallet and by subject", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1, w2 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w1.meta.id,
      }),
    );
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w2.meta.id,
        role: "controller",
      }),
    );

    const graph = unwrap(
      await engine.invoke("graph.forSubject", { id: person.meta.id }),
    );
    assert.equal(graph.wallets.length, 2);
    assert.deepEqual(graph.wallets.map((w) => w.link.role).sort(), [
      "controller",
      "owner",
    ]);

    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w2.meta.id,
          txRef: "t-2",
          direction: "sell",
        }),
      }),
    );
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          fromWalletId: w1.meta.id,
          toWalletId: w2.meta.id,
          txRef: "t-3",
          direction: "transfer_out",
        }),
      }),
    );

    assert.equal(
      unwrap(await engine.invoke("tx.list", { subjectId: person.meta.id }))
        .length,
      3,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.list", { walletId: w1.meta.id })).length,
      2,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.list", { walletId: w2.meta.id })).length,
      2,
    );

    const wg = unwrap(
      await engine.invoke("graph.forWallet", { id: w1.meta.id }),
    );
    assert.equal(wg.subjects.length, 1);
    assert.equal(wg.transactions.length, 2);

    // A second subject on the same wallet flags both links as shared.
    const other = unwrap(
      await engine.invoke("subject.upsert", {
        subject: { kind: "legal_entity", displayName: "Other LLC" },
      }),
    );
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: other.meta.id,
        walletId: w1.meta.id,
        role: "beneficiary",
      }),
    );
    const wg2 = unwrap(
      await engine.invoke("graph.forWallet", { id: w1.meta.id }),
    );
    assert.equal(wg2.subjects.length, 2);
    assert.ok(wg2.subjects.every((s) => s.link.shared));
  });
});

test("void + adjustment keep the hash chain intact and refuse double replacement", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person, w1 } = await personAndWallets(engine);
    const a = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    const b = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
          txRef: "t-2",
        }),
      }),
    );
    assert.equal(b.prevHash, a.hash);

    const v = unwrap(
      await engine.invoke("tx.void", { id: a.id, reason: "booked twice" }),
    );
    assert.equal(v.status, "void");
    assert.equal(v.replacesId, a.id);
    assert.equal(v.prevHash, b.hash);

    const adj = unwrap(
      await engine.invoke("tx.adjust", {
        id: b.id,
        changes: { qty: "0.02" },
        reason: "typo in qty",
      }),
    );
    assert.equal(adj.status, "adjustment");
    assert.equal(adj.qty, "0.02");
    assert.equal(adj.notionalQuote, "857");
    assert.equal(adj.localNo, b.localNo);
    assert.equal(adj.prevHash, v.hash);

    expectFail(
      await engine.invoke("tx.void", { id: a.id, reason: "again" }),
      "TX_ALREADY_REPLACED",
    );
    expectFail(
      await engine.invoke("tx.adjust", {
        id: b.id,
        changes: {},
        reason: "again",
      }),
      "TX_ALREADY_REPLACED",
    );

    const verify = unwrap(await engine.invoke("tx.chain.verify", undefined));
    assert.deepEqual(verify, { ok: true, breakAt: null, length: 4 });

    // Original still on disk, untouched, and the whole file re-verifies on reopen.
    unwrap(await engine.invoke("vault.close", undefined));
    const stat = unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.equal(stat.chainOk, true);
    const original = unwrap(await engine.invoke("tx.get", { id: a.id })) as {
      status: string;
      replacedById: string;
    };
    assert.equal(original.status, "posted");
    assert.equal(original.replacedById, v.id);

    // Tamper with the month file → chain reported broken on next open.
    unwrap(await engine.invoke("vault.close", undefined));
    const file = path.join(vaultPath, "transactions", "2026", "09.jsonl");
    const text = await readFile(file, "utf8");
    await writeFile(
      file,
      text.replace('"qty":"0.015"', '"qty":"0.016"'),
      "utf8",
    );
    const tampered = unwrap(
      await engine.invoke("vault.open", { path: vaultPath }),
    );
    assert.equal(tampered.chainOk, false);
    assert.equal(tampered.chainBreakAt, a.id);
  });
});

test("posting requires a subject unless kind is internal; drafts are not chained", async () => {
  await withVault(async ({ engine }) => {
    expectFail(
      await engine.invoke("tx.post", { tx: txInput({}) }),
      "TX_NEEDS_SUBJECT",
    );
    const internal = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          kind: "internal",
          direction: "fee",
          onChain: false,
          qty: "0",
          asset: "AMD",
          price: null,
          quoteCcy: "AMD",
          feeType: "custody",
          feeAsset: "AMD",
          feeAmountMinor: 1_500_000,
          feeDecimals: 2,
          feeSide: "charged_to_customer",
          vatAmountMinor: 300_000,
        }),
      }),
    );
    assert.equal(internal.status, "posted");

    const draft = unwrap(
      await engine.invoke("tx.draft.save", { tx: txInput({}) }),
    );
    assert.equal(draft.status, "draft");
    assert.equal(
      unwrap(await engine.invoke("tx.draft.list", undefined)).length,
      1,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).length,
      1,
    );
    expectFail(
      await engine.invoke("tx.post", { id: draft.id }),
      "TX_NEEDS_SUBJECT",
    );

    const { person } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("tx.draft.save", {
        tx: { ...txInput({}), id: draft.id, primarySubjectId: person.meta.id },
      }),
    );
    const posted = unwrap(await engine.invoke("tx.post", { id: draft.id }));
    assert.equal(posted.id, draft.id);
    assert.equal(
      unwrap(await engine.invoke("tx.draft.list", undefined)).length,
      0,
    );
    expectFail(
      await engine.invoke("tx.post", { id: draft.id }),
      "TX_ALREADY_POSTED",
    );
  });
});

test("seed install / remove never touches user rows", async () => {
  await withVault(
    async ({ engine }) => {
      const before = unwrap(await engine.invoke("vault.stat", undefined))!;
      assert.equal(before.counts.subjects, 3);
      assert.equal(before.counts.transactions, 8);
      const cc = unwrap(await engine.invoke("crosscheck.list", undefined));
      assert.equal(cc.orphanWallets.length, 1);
      assert.equal(cc.subjectsMissingKyc.length, 1);

      // User adds a real subject and attaches a seed wallet to it.
      const { person } = await personAndWallets(engine);
      const seedWallet = cc.orphanWallets[0]!;
      unwrap(
        await engine.invoke("link.subjectWallet.set", {
          subjectId: person.meta.id,
          walletId: seedWallet.id,
        }),
      );
      const seedSubject = cc.subjectsMissingKyc[0]!;
      expectFail(
        await engine.invoke("subject.upsert", {
          subject: {
            id: seedSubject.id,
            kind: "natural_person",
            displayName: "x",
          },
        }),
        "VALIDATION",
      );

      const removed = unwrap(await engine.invoke("seed.remove", undefined));
      assert.equal(removed.prunedLinks, 1);
      const after = unwrap(await engine.invoke("vault.stat", undefined))!;
      assert.equal(after.seedInstalled, false);
      assert.equal(after.counts.subjects, 1);
      assert.equal(after.counts.wallets, 2);
      assert.equal(after.counts.transactions, 0);
      assert.equal(
        unwrap(await engine.invoke("subject.get", { id: person.meta.id })).meta
          .displayName,
        "Test Person",
      );
      expectFail(
        await engine.invoke("seed.remove", undefined),
        "SEED_NOT_INSTALLED",
      );

      unwrap(await engine.invoke("seed.install", undefined));
      assert.equal(
        unwrap(await engine.invoke("vault.stat", undefined))!.counts.subjects,
        4,
      );
    },
    { seed: true },
  );
});

test("a copied vault folder opens on a fresh engine with identical content", async () => {
  await withVault(
    async ({ engine, vaultPath, dir }) => {
      const { person, w1 } = await personAndWallets(engine);
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            primarySubjectId: person.meta.id,
            toWalletId: w1.meta.id,
          }),
        }),
      );
      unwrap(await engine.invoke("vault.close", undefined));

      const copy = path.join(dir, "Copy.opendram");
      await cp(vaultPath, copy, { recursive: true });
      await rm(path.join(copy, ".lock"), { force: true });

      const other = new Engine({ actor: "other-machine" });
      try {
        const stat = unwrap(await other.invoke("vault.open", { path: copy }));
        assert.equal(stat.displayName, "Test Desk");
        assert.equal(stat.counts.subjects, 4);
        assert.equal(stat.counts.transactions, 9);
        assert.equal(stat.chainOk, true);
        const txs = unwrap(
          await other.invoke("tx.list", { subjectId: person.meta.id }),
        );
        assert.equal(txs.length, 1);
      } finally {
        await other.close();
      }
    },
    { seed: true },
  );
});

test("refuses to open a vault newer than the engine", async () => {
  const dir = await tempDir();
  const engine = new Engine();
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Future",
        locale: "en",
      }),
    );
    unwrap(await engine.invoke("vault.close", undefined));
    const yaml = path.join(created.path, "vault.yaml");
    await writeFile(
      yaml,
      (await readFile(yaml, "utf8")).replace(
        `schemaVersion: ${SCHEMA_VERSION}`,
        "schemaVersion: 99",
      ),
      "utf8",
    );
    expectFail(
      await engine.invoke("vault.open", { path: created.path }),
      "VAULT_NEWER_THAN_ENGINE",
    );
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("second engine cannot open a locked vault; stale lock is taken over", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const other = new Engine();
    try {
      expectFail(
        await other.invoke("vault.open", { path: vaultPath }),
        "VAULT_LOCKED",
      );
    } finally {
      await other.close();
    }
    void engine;
    await writeFile(
      path.join(vaultPath, ".lock"),
      JSON.stringify({
        pid: 999999,
        host: (await import("node:os")).hostname(),
        at: "2020-01-01T00:00:00Z",
      }),
    );
    const third = new Engine();
    try {
      unwrap(await third.invoke("vault.open", { path: vaultPath }));
    } finally {
      await third.close();
    }
  });
});

test("engine errors are human sentences with a field, not Zod dumps", async () => {
  await withVault(async ({ engine }) => {
    const res = await engine.invoke("subject.upsert", {
      subject: { kind: "robot", displayName: "x" },
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, "VALIDATION");
      assert.equal(res.field, "kind");
      assert.match(res.messageHy, /Դաշտը/);
      assert.match(res.messageEn, /not valid/);
    }
    const missing = await engine.invoke("wallet.upsert", {
      wallet: { chain: "bitcoin" },
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.code, "REQUIRED");
    const closed = new Engine();
    expectFail(
      await closed.invoke("subject.list", undefined),
      "VAULT_NOT_OPEN",
    );
  });
});
