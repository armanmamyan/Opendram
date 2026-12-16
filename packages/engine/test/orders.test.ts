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

test("orders need an approved user", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    expectFail(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "buy",
        asset: "USDT",
        qty: "100",
      }),
      "KYC_NOT_APPROVED",
    );
  });
});

test("order transitions move forward or cancel", () => {
  assert.equal(canTransition("requested", "sourcing"), true);
  assert.equal(canTransition("sourcing", "quoted"), false);
  assert.equal(canTransition("funded", "cancelled"), true);
  assert.equal(canTransition("cancelled", "requested"), false);
});
