import assert from "node:assert/strict";
import { test } from "node:test";
import { canTransition } from "../src/vault/orders.ts";
import {
  expectFail,
  personAndWallets,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("order lifecycle: take, source liquidity, deliver", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(
      engine,
      "USDT",
      new Date().toISOString().slice(0, 10),
      "386.40",
    );
    const order = unwrap(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "buy",
        asset: "usdt",
        network: "tron",
        qty: "10000",
        quotedRate: "390",
        note: "Client wants 10K USDT, desk is short",
      }),
    );
    assert.equal(order.meta.status, "requested");
    assert.equal(order.meta.localNo, 1);
    assert.equal(order.meta.asset, "USDT");
    assert.equal(order.meta.calcRateNum, "386.40");

    unwrap(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "funded",
      }),
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "quoted",
      }),
      "ORDER_TRANSITION_INVALID",
    );

    await recordRate(engine, "USDT", "2026-09-02", "386.00");
    const sourcing = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          kind: "internal",
          direction: "buy",
          asset: "USDT",
          qty: "10000",
          price: "1",
          quoteCcy: "USD",
          venue: "platform",
        }),
      }),
    );
    const linked = unwrap(
      await engine.invoke("order.linkSourcing", {
        id: order.meta.id,
        txId: sourcing.id,
      }),
    );
    assert.equal(linked.meta.status, "sourcing");

    const wrongUser = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          kind: "internal",
          asset: "USDT",
          quoteCcy: "USD",
          price: "1",
        }),
      }),
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "fulfilled",
        fulfilmentTxId: wrongUser.id,
      }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "fulfilled",
      }),
      "REQUIRED",
    );
    const delivery = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          direction: "buy",
          asset: "USDT",
          qty: "10000",
          quoteCcy: "AMD",
          txRateNum: "390",
          network: "tron",
        }),
      }),
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "fulfilled",
        fulfilmentTxId: delivery.id,
      }),
      "ORDER_TRANSITION_INVALID",
    );
    unwrap(
      await engine.invoke("kyt.record", {
        txId: delivery.id,
        factor: "Verified",
        severity: "low",
        decision: "allow",
      }),
    );
    const done = unwrap(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "fulfilled",
        fulfilmentTxId: delivery.id,
      }),
    );
    assert.equal(done.meta.status, "fulfilled");
    assert.notEqual(done.meta.closedAt, null);
    assert.deepEqual(
      done.meta.events.map((e) => e.status),
      ["requested", "funded", "sourcing", "fulfilled"],
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: order.meta.id,
        status: "cancelled",
      }),
      "ORDER_TRANSITION_INVALID",
    );

    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    const open = unwrap(await engine.invoke("order.list", { status: "open" }));
    assert.equal(open.length, 0);
    const all = unwrap(
      await engine.invoke("order.list", { subjectId: person.meta.id }),
    );
    assert.equal(all[0]?.sourcedQty, "10000");
    const xlsx = unwrap(
      await engine.invoke("export.xlsx", { scope: { txIds: [delivery.id] } }),
    );
    assert.equal(xlsx.rows.transactions, 1);
  });
});

test("requests can precede KYC but financial actions cannot", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const { meta } = unwrap(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "buy",
        asset: "USDT",
        qty: "100",
      }),
    );
    assert.equal(
      unwrap(await engine.invoke("order.get", { id: meta.id })).summary.stage,
      "kyc",
    );
    expectFail(
      await engine.invoke("order.transition", {
        id: meta.id,
        status: "funded",
      }),
      "KYC_NOT_APPROVED",
    );
    unwrap(
      await engine.invoke("order.transition", {
        id: meta.id,
        status: "cancelled",
      }),
    );
  });
});

test("queue tracks ownership, draft linkage, independent risk, review and settlement", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine);
    const {
      meta: { id },
    } = unwrap(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "buy",
        asset: "BTC",
        qty: "2",
        quotedRate: "100",
        quoteCcy: "USD",
      }),
    );
    const queue = async () =>
      unwrap(await engine.invoke("order.queue", {})).rows;
    const row = async () => (await queue())[0]!;
    assert.equal((await row()).quoteTotal, "200");
    unwrap(await engine.invoke("order.assign", { id, operatorId: "one" }));
    unwrap(await engine.invoke("order.assign", { id, operatorId: null }));
    unwrap(await engine.invoke("order.assign", { id, operatorId: "two" }));
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const tx = txInput({
      primarySubjectId: person.meta.id,
      asset: "BTC",
      direction: "buy",
      qty: "2",
      price: "100",
      quoteCcy: "USD",
    });
    const leg = { ...tx, orderId: id, orderRole: "fulfil" };
    expectFail(
      await engine.invoke("tx.post", { tx: { ...leg, qty: "1" } }),
      "ORDER_TRANSITION_INVALID",
    );
    const draft = unwrap(await engine.invoke("tx.draft.save", { tx: leg }));
    assert.equal((await row()).draftId, draft.id);
    const { id: txId } = unwrap(
      await engine.invoke("tx.post", { id: draft.id }),
    );
    expectFail(
      await engine.invoke("tx.post", { tx: leg }),
      "ORDER_TRANSITION_INVALID",
    );
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.equal((await queue()).length, 1);
    assert.equal((await row()).operatorId, "two");
    assert.equal((await row()).stage, "review");
    assert.equal((await row()).kyt, "not_started");
    const settle = () =>
      engine.invoke("order.transition", {
        id,
        status: "fulfilled",
        fulfilmentTxId: txId,
      });
    expectFail(await settle(), "ORDER_TRANSITION_INVALID");
    unwrap(
      await engine.invoke("kyt.record", {
        txId,
        factor: "Reviewed",
        severity: "low",
        decision: "allow",
      }),
    );
    assert.equal((await row()).stage, "ready");
    const view = unwrap(
      await engine.invoke("kyt.record", {
        txId,
        factor: "Investigate",
        severity: "high",
        decision: "hold",
      }),
    );
    assert.equal((await row()).stage, "review");
    expectFail(await settle(), "ORDER_TRANSITION_INVALID");
    unwrap(
      await engine.invoke("kyt.record", {
        txId,
        factor: "Resolved",
        severity: "low",
        decision: "allow",
        supersedesId: view.rows[0]!.id,
      }),
    );
    unwrap(await settle());
    assert.equal((await row()).stage, "completed");
    assert.equal((await row()).settlement, "settled");
  });
});

test("existing trades appear once, with their own cases and no writes until assigned", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const tx = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          direction: "buy",
          asset: "BTC",
          price: "90",
          qty: "2",
          quoteCcy: "USD",
        }),
      }),
    );
    const queue = async () =>
      unwrap(await engine.invoke("order.queue", {})).rows;
    assert.equal((await queue())[0]?.stage, "posted");
    assert.equal(unwrap(await engine.invoke("order.list", {})).length, 0);
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Blocked",
        severity: "severe",
        decision: "block",
      }),
    );
    assert.equal((await queue())[0]?.stage, "blocked");
    assert.equal((await queue())[0]?.cases.length, 1);
    unwrap(
      await engine.invoke("order.assign", { id: tx.id, operatorId: "desk" }),
    );
    assert.equal((await queue()).length, 1);
    assert.equal((await queue())[0]?.operatorId, "desk");
  });
});

test("order transitions move forward or cancel", () => {
  assert.equal(canTransition("requested", "sourcing"), true);
  assert.equal(canTransition("sourcing", "quoted"), false);
  assert.equal(canTransition("funded", "cancelled"), true);
  assert.equal(canTransition("cancelled", "requested"), false);
});

test("corrections require fresh screening and a void never leaves an order ready", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const {
      meta: { id },
    } = unwrap(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "buy",
        asset: "BTC",
        qty: "1",
        quoteCcy: "USD",
      }),
    );
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const tx = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          qty: "1",
          primarySubjectId: person.meta.id,
          orderId: id,
          orderRole: "fulfil",
        }),
      }),
    );
    const row = async () =>
      unwrap(await engine.invoke("order.get", { id })).summary;
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        severity: "low",
        factor: "Score only",
      }),
    );
    assert.equal((await row()).kyt, "review");
    unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        decision: "allow",
        severity: "low",
        factor: "Reviewed",
      }),
    );
    assert.equal((await row()).stage, "ready");
    const corrected = unwrap(
      await engine.invoke("tx.adjust", {
        id: tx.id,
        changes: { price: "43210" },
        reason: "Corrected price",
      }),
    );
    assert.equal((await row()).txId, corrected.id);
    assert.equal((await row()).kyt, "not_started");
    assert.equal(unwrap(await engine.invoke("order.queue", {})).rows.length, 1);
    unwrap(
      await engine.invoke("tx.void", {
        id: corrected.id,
        reason: "Cancelled trade",
      }),
    );
    assert.equal((await row()).stage, "blocked");
    expectFail(
      await engine.invoke("order.transition", {
        id,
        status: "fulfilled",
        fulfilmentTxId: tx.id,
      }),
      "ORDER_TRANSITION_INVALID",
    );
  });
});
