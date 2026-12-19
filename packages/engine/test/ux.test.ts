import assert from "node:assert/strict";
import { test } from "node:test";
import {
  expectFail,
  personAndWallets,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("wallets: organization wallets are separate from customer and unassigned ones", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w1.meta.id,
        role: "owner",
      }),
    );
    const treasury = unwrap(
      await engine.invoke("wallet.upsert", {
        wallet: {
          chain: "tron",
          address: "TTreasury000000000000000000000001",
          label: "Treasury",
          organization: true,
        },
      }),
    );
    assert.equal(treasury.meta.organization, true);

    const ids = async (owner: "organization" | "customer" | "unassigned") =>
      unwrap(await engine.invoke("wallet.list", { owner })).map((w) => w.id);
    assert.deepEqual(await ids("organization"), [treasury.meta.id]);
    assert.deepEqual(await ids("customer"), [w1.meta.id]);
    const unassigned = await ids("unassigned");
    assert.ok(!unassigned.includes(treasury.meta.id));
    assert.ok(!unassigned.includes(w1.meta.id));

    // The organization's own wallet is not a wallet that still needs an owner.
    const stats = unwrap(await engine.invoke("dashboard.stats", undefined));
    assert.equal(stats.unlinkedWallets, unassigned.length);
    const unlinked = unwrap(
      await engine.invoke("wallet.list", { owner: "unassigned" }),
    );
    assert.deepEqual(unlinked.map((w) => w.id).sort(), [...unassigned].sort());
  });
});

test("customers: search finds a customer by wallet address or label", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w1.meta.id,
        role: "owner",
      }),
    );
    const byAddress = unwrap(
      await engine.invoke("subject.list", {
        query: w1.meta.address.slice(4, 20).toUpperCase(),
      }),
    );
    assert.deepEqual(
      byAddress.map((s) => s.id),
      [person.meta.id],
    );
    const none = unwrap(
      await engine.invoke("subject.list", { query: "no-such-wallet" }),
    );
    assert.equal(none.length, 0);
  });
});

test("transactions: start and end dates are optional and ordered", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    const base = {
      primarySubjectId: person.meta.id,
      toWalletId: w1.meta.id,
      network: "bitcoin",
    };
    const plain = unwrap(await engine.invoke("tx.post", { tx: txInput(base) }));
    assert.equal("startedAt" in plain, false);
    assert.equal("endedAt" in plain, false);

    const dated = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          ...base,
          startedAt: "2026-09-01T10:00:00+04:00",
          endedAt: "2026-09-03T18:30:00+04:00",
        }),
      }),
    );
    assert.equal(dated.startedAt, "2026-09-01T10:00:00+04:00");
    assert.equal(dated.endedAt, "2026-09-03T18:30:00+04:00");

    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({
          ...base,
          startedAt: "2026-09-03T10:00:00+04:00",
          endedAt: "2026-09-01T10:00:00+04:00",
        }),
      }),
      "VALIDATION",
    );
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("cases: a rejected KYC opens one case for the customer", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const reject = () =>
      engine.invoke("applicant.manual", {
        subjectId: person.meta.id,
        kycStatus: "rejected",
        reasonText: "Document is not genuine",
      });
    unwrap(await reject());
    let cases = unwrap(await engine.invoke("case.list", { status: "all" }));
    assert.equal(cases.length, 1);
    assert.equal(cases[0]!.kind, "kyc_gap");
    assert.equal(cases[0]!.status, "open");
    assert.equal(cases[0]!.subjectId, person.meta.id);

    // A second rejection while the case is still open adds nothing.
    unwrap(
      await engine.invoke("applicant.manual", {
        subjectId: person.meta.id,
        kycStatus: "pending",
      }),
    );
    unwrap(await reject());
    cases = unwrap(await engine.invoke("case.list", { status: "all" }));
    assert.equal(cases.length, 1);
  });
});

test("cases: a blocked transaction opens one case, a low factor opens none", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    const tx = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
          network: "bitcoin",
        }),
      }),
    );
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Round amount",
        severity: "low",
      }),
    );
    assert.equal(
      unwrap(await engine.invoke("case.list", { status: "all" })).length,
      0,
    );
    const block = () =>
      engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Sanctioned counterparty",
        severity: "severe",
        decision: "block",
      });
    unwrap(await block());
    unwrap(await block());
    const cases = unwrap(await engine.invoke("case.list", { status: "all" }));
    assert.equal(cases.length, 1);
    assert.equal(cases[0]!.kind, "alert");
    assert.equal(cases[0]!.txId, tx.id);
    assert.equal(cases[0]!.subjectId, person.meta.id);
  });
});

test("wallets: an organization wallet cannot belong to a customer", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1, w2 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w1.meta.id,
        role: "owner",
      }),
    );
    expectFail(
      await engine.invoke("wallet.upsert", {
        wallet: { ...w1.meta, organization: true },
      }),
      "WALLET_HAS_CUSTOMERS",
    );
    unwrap(
      await engine.invoke("wallet.upsert", {
        wallet: { ...w2.meta, organization: true },
      }),
    );
    expectFail(
      await engine.invoke("link.subjectWallet.set", {
        subjectId: person.meta.id,
        walletId: w2.meta.id,
        role: "owner",
      }),
      "WALLET_IS_ORGANIZATION",
    );
  });
});
