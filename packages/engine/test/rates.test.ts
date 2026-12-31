import assert from "node:assert/strict";
import { test } from "node:test";
import {
  expectFail,
  personAndWallets,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

const usdtSale = {
  direction: "sell",
  kind: "otc",
  asset: "USDT",
  qty: "1000",
  price: null,
  quoteCcy: "AMD",
  network: "tron",
};

test("rates: newest entry per day wins, removal is a tombstone", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    await recordRate(engine, "USDT", "2026-09-01", "386.10");
    await recordRate(engine, "USDT", "2026-09-01", "386.40");
    await recordRate(engine, "USDC", "2026-09-01", "386.20");
    const all = unwrap(await engine.invoke("rates.list", undefined));
    assert.equal(all.length, 2);
    assert.equal(all.find((r) => r.asset === "USDT")?.rate, "386.40");
    unwrap(
      await engine.invoke("rates.remove", {
        date: "2026-09-01",
        asset: "USDC",
      }),
    );
    // Reopen: state is rebuilt from rates/rates.jsonl.
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    const after = unwrap(await engine.invoke("rates.list", undefined));
    assert.deepEqual(
      after.map((r) => [r.asset, r.rate]),
      [["USDT", "386.40"]],
    );
  });
});

test("rates: only stablecoins take a rate", async () => {
  await withVault(async ({ engine }) => {
    expectFail(
      await engine.invoke("rates.record", {
        date: "2026-09-01",
        asset: "BTC",
        rate: "1",
      }),
      "VALIDATION",
    );
    const today = unwrap(await engine.invoke("rates.today", undefined));
    assert.deepEqual(today.stablecoins, ["USDT", "USDC"]);
    assert.deepEqual(today.missing, ["USDT", "USDC"]);
  });
});

test("rates: lookup falls back to the last business day, within a week", async () => {
  await withVault(async ({ engine }) => {
    await recordRate(engine, "USDT", "2026-09-04", "386.00");
    const sat = unwrap(
      await engine.invoke("rates.lookup", {
        date: "2026-09-05",
        asset: "USDT",
      }),
    );
    assert.equal(sat.entry?.rate, "386.00");
    assert.equal(sat.stale, true);
    assert.equal(sat.ageDays, 1);
    const late = unwrap(
      await engine.invoke("rates.lookup", {
        date: "2026-09-20",
        asset: "USDT",
      }),
    );
    assert.equal(late.entry, null);
  });
});

test("a stablecoin/AMD deal needs the day's CBA rate and snapshots it", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const tx = txInput({
      ...usdtSale,
      primarySubjectId: person.meta.id,
      txRateNum: "389.50",
    });
    expectFail(await engine.invoke("tx.post", { tx }), "RATE_MISSING");
    const rate = await recordRate(engine, "USDT", "2026-09-02", "386.40");
    const row = unwrap(await engine.invoke("tx.post", { tx }));
    assert.equal(row.calcRateNum, "386.40");
    assert.equal(row.calcRateDate, "2026-09-02");
    assert.equal(row.calcRateId, rate.id);
    assert.equal(row.txRateNum, "389.50");
    assert.equal(row.price, "389.50");
    assert.equal(row.notionalQuote, "389500");
    assert.equal(row.network, "tron");
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("a stablecoin/AMD deal needs a transaction rate", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine, "USDT", "2026-09-02", "386.40");
    const res = await engine.invoke("tx.post", {
      tx: txInput({ ...usdtSale, primarySubjectId: person.meta.id }),
    });
    expectFail(res, "REQUIRED");
    assert.equal(!res.ok && res.field, "txRateNum");
  });
});

test("non-stablecoin rows stay free of rate keys", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const row = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({ primarySubjectId: person.meta.id }),
      }),
    );
    assert.equal("calcRateNum" in row, false);
    assert.equal("txRateNum" in row, false);
    assert.equal("network" in row, false);
  });
});

test("rates are kept per quote currency across a pack switch", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const q = { date: "2026-09-02", asset: "USDT" };
    const lookup = async () =>
      unwrap(await engine.invoke("rates.lookup", q)).entry;
    const list = async () =>
      unwrap(await engine.invoke("rates.list", undefined)).map((r) => [
        r.quote,
        r.rate,
      ]);
    await recordRate(engine, q.asset, q.date, "386.40");

    unwrap(await engine.invoke("pack.set", { id: "GENERIC" }));
    assert.equal(await lookup(), null, "an AMD rate is not a USD rate");
    assert.equal(
      unwrap(await engine.invoke("rates.lookup", { ...q, date: "2026-09-03" }))
        .entry,
      null,
      "nor through the stale fallback",
    );
    assert.deepEqual(await list(), []);
    assert.deepEqual(unwrap(await engine.invoke("rates.remove", q)), {
      removed: false,
    });
    await recordRate(engine, q.asset, q.date, "1.01");
    assert.equal((await lookup())?.rate, "1.01");

    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.deepEqual(await list(), [["USD", "1.01"]]);
    unwrap(await engine.invoke("rates.remove", q));

    unwrap(await engine.invoke("pack.set", { id: "AM-2026" }));
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.deepEqual(await list(), [["AMD", "386.40"]]);
  });
});

test("a deal draft drops a reference rate from another pack's currency", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine, "USDT", "2026-09-02", "386.40");
    const movement = {
      id: "m1",
      asset: "USDT",
      network: "tron",
      qty: "10",
      rate: "2.72",
    };
    const draft = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          deal: {
            version: 1,
            type: "sell",
            valuationCcy: "AMD",
            gives: [movement],
          },
        }),
      }),
    );
    assert.equal(draft.deal?.gives[0]?.referenceRate?.quote, "AMD");
    unwrap(await engine.invoke("pack.set", { id: "GENERIC" }));
    const again = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: txInput({
          id: draft.id,
          primarySubjectId: person.meta.id,
          deal: draft.deal,
        }),
      }),
    );
    assert.equal(again.deal?.gives[0]?.referenceRate ?? null, null);
  });
});
