import assert from "node:assert/strict";
import { test } from "node:test";
import type { Engine } from "../src/protocol/engine.ts";
import {
  expectFail,
  personAndWallets,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

const BOOKED = "2026-09-02T13:50:00+04:00";
const usd = (major: number) => major * 100;

async function treasury(engine: Engine) {
  return unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "ethereum",
        address: "0xTreasury0000000000000000000000000000001",
        label: "Treasury",
        organization: true,
      },
    }),
  );
}

type Move = {
  id: string;
  asset: string;
  network: string;
  qty: string;
  rate: string;
};

function receive(m: Move) {
  return {
    ...m,
    destination: { kind: "customer_wallet", address: "0xCustomer" + m.id },
  };
}

function give(m: Move, walletId: string) {
  return { ...m, destination: { kind: "company_wallet", walletId } };
}

function deal(over: Record<string, unknown>) {
  return {
    version: 1,
    valuationCcy: "USD",
    operator: { id: "test", name: "Operator" },
    charges: { exchangeCommissionMinor: usd(10) },
    fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    ...over,
  };
}

function leg(subjectId: string, orderId: string, d: Record<string, unknown>) {
  return {
    tx: {
      bookedAt: BOOKED,
      primarySubjectId: subjectId,
      orderId,
      orderRole: "fulfil",
      deal: d,
    },
  };
}

const BUY_ROWS: Move[] = [
  { id: "r1", asset: "BTC", network: "bitcoin", qty: "0.5", rate: "60000" },
  { id: "r2", asset: "ETH", network: "ethereum", qty: "2", rate: "3000" },
  { id: "r3", asset: "ETH", network: "arbitrum", qty: "3", rate: "3000" },
];

test("multi-row order: per-asset sourcing, row matching, per-movement settlement gates completion", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const subjectId = person.meta.id;
    const order = unwrap(
      await engine.invoke("order.create", {
        subjectId,
        side: "buy",
        quoteCcy: "USD",
        receives: [
          { asset: "btc", network: "Bitcoin", qty: "0.5", quotedRate: "60000" },
          { asset: "ETH", network: "ethereum", qty: "2", quotedRate: "3000" },
          // No network: any network matches.
          { asset: "ETH", qty: "3", quotedRate: "3000" },
        ],
      }),
    );
    const id = order.meta.id;
    // Top-level fields mirror the primary row.
    assert.equal(order.meta.asset, "BTC");
    assert.equal(order.meta.network, "bitcoin");
    assert.equal(order.meta.qty, "0.5");
    assert.equal(order.meta.quotedRate, "60000");
    assert.equal(order.meta.receives?.length, 3);
    assert.equal(order.meta.gives, undefined);
    const get = async () =>
      unwrap(await engine.invoke("order.get", { id })).summary;
    let s = await get();
    assert.equal(s.rowCount, 3);
    assert.equal(s.quoteTotal, "45000");
    assert.equal(s.terms.explicit, true);

    // Liquidity is tracked per asset the customer receives.
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const buy = async (asset: string, qty: string) =>
      unwrap(
        await engine.invoke("tx.post", {
          tx: txInput({
            kind: "internal",
            asset,
            qty,
            price: "1",
            venue: "platform",
          }),
        }),
      );
    unwrap(
      await engine.invoke("order.linkSourcing", {
        id,
        txId: (await buy("BTC", "0.5")).id,
      }),
    );
    s = await get();
    assert.equal(s.stage, "liquidity");
    assert.deepEqual(
      s.sourcing.map((l) => [l.asset, l.required, l.sourced, l.covered]),
      [
        ["BTC", "0.5", "0.5", true],
        ["ETH", "5", "0", false],
      ],
    );
    assert.equal(s.sourcedQty, "0.5");
    expectFail(
      await engine.invoke("order.linkSourcing", {
        id,
        txId: (await buy("SOL", "1")).id,
      }),
      "VALIDATION",
    );
    unwrap(
      await engine.invoke("order.linkSourcing", {
        id,
        txId: (await buy("ETH", "4")).id,
      }),
    );
    assert.equal((await get()).stage, "liquidity");
    unwrap(
      await engine.invoke("order.linkSourcing", {
        id,
        txId: (await buy("ETH", "1")).id,
      }),
    );
    s = await get();
    assert.equal(s.stage, "processing");
    assert.ok(s.sourcing.every((l) => l.covered));

    // Any row that differs, is missing or is extra refuses the link.
    const variants: Move[][] = [
      BUY_ROWS.map((m) => (m.id === "r2" ? { ...m, asset: "USDC" } : m)),
      BUY_ROWS.map((m) => (m.id === "r2" ? { ...m, qty: "2.5" } : m)),
      BUY_ROWS.map((m) => (m.id === "r1" ? { ...m, network: "ethereum" } : m)),
      BUY_ROWS.slice(0, 2),
      [
        ...BUY_ROWS,
        {
          id: "r4",
          asset: "BTC",
          network: "bitcoin",
          qty: "0.1",
          rate: "60000",
        },
      ],
    ];
    for (const rows of variants)
      expectFail(
        await engine.invoke(
          "tx.post",
          leg(
            subjectId,
            id,
            deal({ type: "buy", receives: rows.map(receive) }),
          ),
        ),
        "ORDER_TRANSITION_INVALID",
      );
    // Wrong valuation currency.
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          id,
          deal({
            type: "buy",
            valuationCcy: "AMD",
            receives: BUY_ROWS.map(receive),
          }),
        ),
      ),
      "ORDER_TRANSITION_INVALID",
    );

    // Rows in another order still match row by row.
    const posted = unwrap(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          id,
          deal({ type: "buy", receives: [...BUY_ROWS].reverse().map(receive) }),
        ),
      ),
    );
    s = await get();
    assert.equal(s.txId, posted.id);
    assert.deepEqual(
      s.terms.receives.map((r) => r.movementId),
      ["r1", "r2", "r3"],
    );
    assert.equal(s.movements.length, 3);
    assert.equal(s.settlement, "pending");
    assert.deepEqual(s.settlementProgress, { settled: 0, failed: 0, total: 3 });
    assert.equal(s.kytApplies, true);
    assert.equal(s.stage, "review");
    assert.equal(s.kycAtPosting?.status, "approved");
    // One queue entry per customer transaction.
    const queue = unwrap(await engine.invoke("order.queue", {})).rows;
    assert.equal(queue.filter((r) => r.txId === posted.id).length, 1);

    unwrap(
      await engine.invoke("kyt.record", {
        txId: posted.id,
        factor: "Reviewed",
        severity: "low",
        decision: "allow",
      }),
    );
    assert.equal((await get()).stage, "ready");
    const complete = () =>
      engine.invoke("order.transition", {
        id,
        status: "fulfilled",
        fulfilmentTxId: posted.id,
      });
    const settle = (
      movementId: string,
      status: "pending" | "settled" | "failed",
      transferRef?: string,
    ) =>
      engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId,
        status,
        transferRef,
      });
    const refused = await complete();
    expectFail(refused, "ORDER_TRANSITION_INVALID");
    assert.equal(!refused.ok && refused.field, "settlement");

    unwrap(await settle("r1", "settled", "btc-tx-1"));
    s = await get();
    assert.equal(s.settlement, "partial");
    assert.deepEqual(s.settlementProgress, { settled: 1, failed: 0, total: 3 });
    assert.equal(s.openMovements, 2);
    assert.equal(s.terms.receives[0]?.transferRef, "btc-tx-1");
    assert.equal(s.terms.receives[0]?.status, "settled");
    expectFail(await complete(), "ORDER_TRANSITION_INVALID");

    // A failed movement fails the entry until it is corrected.
    unwrap(await settle("r2", "failed"));
    s = await get();
    assert.equal(s.settlement, "failed");
    assert.equal(s.stage, "blocked");
    expectFail(await complete(), "ORDER_TRANSITION_INVALID");
    unwrap(await settle("r2", "settled"));
    assert.equal((await get()).settlement, "partial");
    unwrap(await settle("r3", "settled"));
    s = await get();
    assert.equal(s.settlement, "settled");
    assert.equal(s.openMovements, 0);
    assert.equal(s.stage, "ready");
    const done = unwrap(await complete());
    assert.equal(done.meta.status, "fulfilled");
    assert.equal((await get()).stage, "completed");
  });
});

test("exchange order: rows on both sides must all match", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const company = await treasury(engine);
    const subjectId = person.meta.id;
    const { meta } = unwrap(
      await engine.invoke("order.create", {
        subjectId,
        side: "exchange",
        quoteCcy: "USD",
        gives: [
          { asset: "BTC", network: "bitcoin", qty: "1", quotedRate: "60000" },
        ],
        receives: [
          { asset: "ETH", network: "ethereum", qty: "10", quotedRate: "3000" },
          { asset: "ETH", network: "arbitrum", qty: "10", quotedRate: "3000" },
        ],
      }),
    );
    assert.equal(meta.asset, "BTC");
    const id = meta.id;
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const gives = [
      { id: "g1", asset: "BTC", network: "bitcoin", qty: "1", rate: "60000" },
    ];
    const receives = [
      { id: "x1", asset: "ETH", network: "ethereum", qty: "10", rate: "3000" },
      { id: "x2", asset: "ETH", network: "arbitrum", qty: "10", rate: "3000" },
    ];
    const ex = (g: Move[], r: Move[]) =>
      deal({
        type: "exchange",
        gives: g.map((m) => give(m, company.meta.id)),
        receives: r.map(receive),
      });
    // Receiving side right, giving side wrong.
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(subjectId, id, ex([{ ...gives[0]!, qty: "0.9" }], receives)),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    // Same assets, one receive row missing.
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(subjectId, id, ex(gives, receives.slice(0, 1))),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    // A sell deal is not an exchange.
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          id,
          deal({
            type: "sell",
            gives: gives.map((m) => give(m, company.meta.id)),
          }),
        ),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    const posted = unwrap(
      await engine.invoke("tx.post", leg(subjectId, id, ex(gives, receives))),
    );
    const s = unwrap(await engine.invoke("order.get", { id })).summary;
    assert.equal(s.txId, posted.id);
    assert.equal(s.stage, "review");
    assert.deepEqual(
      s.terms.gives.map((r) => r.movementId),
      ["g1"],
    );
    assert.deepEqual(
      s.terms.receives.map((r) => r.movementId),
      ["x1", "x2"],
    );
    assert.deepEqual(s.settlementProgress, { settled: 0, failed: 0, total: 3 });
  });
});

test("consultancy order: named services, no KYT wait", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const subjectId = person.meta.id;
    expectFail(
      await engine.invoke("order.create", {
        subjectId,
        side: "consultancy",
        quoteCcy: "USD",
      }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("order.create", {
        subjectId,
        side: "consultancy",
        quoteCcy: "USD",
        services: [{ name: "Setup" }],
        receives: [{ asset: "BTC", qty: "1" }],
      }),
      "VALIDATION",
    );
    const { meta } = unwrap(
      await engine.invoke("order.create", {
        subjectId,
        side: "consultancy",
        quoteCcy: "USD",
        services: [
          { name: "Tax structuring", price: "400" },
          { name: "Wallet setup", price: "250" },
        ],
      }),
    );
    assert.equal(meta.asset, "USD");
    assert.equal(meta.qty, "0");
    const id = meta.id;
    const get = async () =>
      unwrap(await engine.invoke("order.get", { id })).summary;
    assert.equal((await get()).quoteTotal, "650");
    unwrap(await engine.invoke("order.transition", { id, status: "funded" }));
    const services = [
      { id: "s1", name: "Tax structuring", priceMinor: usd(400) },
      { id: "s2", name: "Wallet setup", priceMinor: usd(250) },
    ];
    const consult = (svc: unknown[]) =>
      deal({
        type: "consultancy",
        services: svc,
        fiat: { method: "bank_transfer", sourceOfFunds: "business" },
      });
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          id,
          consult([services[0], { ...services[1], priceMinor: usd(300) }]),
        ),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(subjectId, id, consult([services[0]])),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    const posted = unwrap(
      await engine.invoke("tx.post", leg(subjectId, id, consult(services))),
    );
    const s = await get();
    assert.equal(s.kytApplies, false);
    assert.equal(s.kyt, null);
    assert.equal(s.settlementProgress, null);
    assert.deepEqual(
      s.terms.services.map((x) => x.serviceId),
      ["s1", "s2"],
    );
    assert.equal(s.stage, "ready");
    const done = unwrap(
      await engine.invoke("order.transition", {
        id,
        status: "fulfilled",
        fulfilmentTxId: posted.id,
      }),
    );
    assert.equal(done.meta.status, "fulfilled");
  });
});

test("single-asset orders: read as one row, matched by a deal or a plain row", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const subjectId = person.meta.id;
    const singleAsset = async () =>
      unwrap(
        await engine.invoke("order.create", {
          subjectId,
          side: "buy",
          asset: "BTC",
          network: "bitcoin",
          qty: "0.5",
          quoteCcy: "USD",
          quotedRate: "60000",
        }),
      ).meta;
    const a = await singleAsset();
    assert.equal(a.receives, undefined);
    const s = unwrap(await engine.invoke("order.get", { id: a.id })).summary;
    assert.equal(s.terms.explicit, false);
    assert.deepEqual(
      s.terms.receives.map((r) => [r.asset, r.network, r.qty, r.quotedRate]),
      [["BTC", "bitcoin", "0.5", "60000"]],
    );
    assert.deepEqual(s.sourcing, [
      { asset: "BTC", required: "0.5", sourced: "0", covered: false },
    ]);
    unwrap(
      await engine.invoke("order.transition", { id: a.id, status: "funded" }),
    );
    // A deal with exactly that one row matches; a second row does not.
    expectFail(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          a.id,
          deal({ type: "buy", receives: BUY_ROWS.slice(0, 2).map(receive) }),
        ),
      ),
      "ORDER_TRANSITION_INVALID",
    );
    const posted = unwrap(
      await engine.invoke(
        "tx.post",
        leg(
          subjectId,
          a.id,
          deal({ type: "buy", receives: BUY_ROWS.slice(0, 1).map(receive) }),
        ),
      ),
    );
    const linked = unwrap(
      await engine.invoke("order.get", { id: a.id }),
    ).summary;
    assert.equal(linked.txId, posted.id);
    assert.equal(linked.terms.receives[0]?.movementId, "r1");
    assert.equal(linked.settlement, "pending");

    // A multi-row order never matches a single-asset row.
    const { meta: multi } = unwrap(
      await engine.invoke("order.create", {
        subjectId,
        side: "buy",
        quoteCcy: "USD",
        receives: [
          { asset: "BTC", qty: "1" },
          { asset: "ETH", qty: "1" },
        ],
      }),
    );
    unwrap(
      await engine.invoke("order.transition", {
        id: multi.id,
        status: "funded",
      }),
    );
    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: subjectId,
          asset: "BTC",
          qty: "1",
          orderId: multi.id,
          orderRole: "fulfil",
        }),
      }),
      "ORDER_TRANSITION_INVALID",
    );
  });
});

test("order.update replaces rows and keeps the primary fields in step", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine);
    const { meta } = unwrap(
      await engine.invoke("order.create", {
        subjectId: person.meta.id,
        side: "sell",
        quoteCcy: "USD",
        gives: [{ asset: "BTC", qty: "1" }],
      }),
    );
    const quoted = unwrap(
      await engine.invoke("order.update", { id: meta.id, quotedRate: "61000" }),
    );
    assert.equal(quoted.meta.quotedRate, "61000");
    assert.equal(quoted.meta.gives?.[0]?.quotedRate, "61000");
    const rows = unwrap(
      await engine.invoke("order.update", {
        id: meta.id,
        gives: [
          { asset: "ETH", network: "ethereum", qty: "4", quotedRate: "3000" },
          { asset: "BTC", qty: "1", quotedRate: "61000" },
        ],
      }),
    );
    assert.equal(rows.meta.asset, "ETH");
    assert.equal(rows.meta.network, "ethereum");
    assert.equal(rows.meta.qty, "4");
    expectFail(
      await engine.invoke("order.update", { id: meta.id, gives: [] }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("order.update", {
        id: meta.id,
        receives: [{ asset: "BTC", qty: "1" }],
      }),
      "VALIDATION",
    );
    // Rows survive a reopen; sell orders need no liquidity.
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    const reread = unwrap(await engine.invoke("order.get", { id: meta.id }));
    assert.deepEqual(
      reread.meta.gives?.map((r) => [r.asset, r.network, r.qty, r.quotedRate]),
      [
        ["ETH", "ethereum", "4", "3000"],
        ["BTC", null, "1", "61000"],
      ],
    );
    const s = reread.summary;
    assert.deepEqual(s.sourcing, []);
    assert.equal(s.quoteTotal, "73000");
  });
});

test("a posted deal without an order is one queue entry settled per movement", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const posted = unwrap(
      await engine.invoke("tx.post", {
        tx: {
          bookedAt: BOOKED,
          primarySubjectId: person.meta.id,
          deal: deal({ type: "buy", receives: BUY_ROWS.map(receive) }),
        },
      }),
    );
    const row = async () => {
      const rows = unwrap(await engine.invoke("order.queue", {})).rows;
      assert.equal(rows.length, 1);
      return rows[0]!;
    };
    let r = await row();
    assert.equal(r.standalone, true);
    assert.equal(r.stage, "posted");
    assert.equal(r.rowCount, 3);
    assert.equal(
      r.terms.receives.every((x) => x.movementId),
      true,
    );
    for (const id of ["r1", "r2"])
      unwrap(
        await engine.invoke("tx.settlement.update", {
          txId: posted.id,
          movementId: id,
          status: "settled",
        }),
      );
    r = await row();
    assert.equal(r.settlement, "partial");
    assert.equal(r.stage, "posted");
    unwrap(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "r3",
        status: "settled",
      }),
    );
    r = await row();
    assert.equal(r.settlement, "settled");
    assert.equal(r.stage, "completed");
    assert.notEqual(r.closedAt, null);
  });
});
