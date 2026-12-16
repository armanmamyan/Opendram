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

const bankBuy = {
  direction: "buy",
  kind: "otc",
  asset: "USDC",
  qty: "480.00",
  price: null,
  quoteCcy: "AMD",
  onChain: true,
  providedAsset: "AMD",
  providedAmountMinor: 20_000_000,
  providedDecimals: 2,
  providedRail: "bank_transfer",
  providedRailRef: "PAY-4412",
  disbursedAsset: "USDC",
  disbursedAmountMinor: 480_000_000,
  disbursedDecimals: 6,
  disbursedRail: "onchain",
  fxFrom: "AMD",
  fxTo: "USDC",
  fxRateNum: "408.333333",
  fxSource: "casp_desk",
  sourceOfFunds: "salary",
  feeType: "commission",
  feeAsset: "AMD",
  feeAmountMinor: 400_000,
  feeDecimals: 2,
  feeSide: "charged_to_customer",
  feeIncludedInProvided: true,
  vatAmountMinor: 80_000,
};

test("a bank buy keeps the fee off the booked quantity", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine);
    const row = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({ ...bankBuy, primarySubjectId: person.meta.id }),
      }),
    );
    assert.equal(row.asset, "USDC");
    assert.equal(row.qty, "480.00");
    assert.equal(row.providedAmountMinor, 20_000_000);
    assert.equal(row.disbursedAmountMinor, 480_000_000);
    assert.equal(row.fxRateNum, "408.333333");
    assert.equal(row.feeAmountMinor, 400_000);
    assert.equal(row.vatApplicable, true);
    assert.equal(row.vatRateBps, 2000);
    assert.equal(row.vatAmountMinor, 80_000);
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("a deposit can omit the provided leg and book a zero fee", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine);
    const row = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          direction: "transfer_in",
          kind: "transfer",
          asset: "BTC",
          qty: "0.002",
          price: null,
          primarySubjectId: person.meta.id,
          feeAmountMinor: 0,
          vatApplicable: false,
        }),
      }),
    );
    assert.equal(row.providedAsset, undefined);
    assert.equal(row.feeAmountMinor, 0);
    assert.equal(row.vatApplicable, false);
  });
});

test("network gas is a second fee row linked to the deal", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine);
    const deal = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({ ...bankBuy, primarySubjectId: person.meta.id }),
      }),
    );
    const gas = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          direction: "fee",
          kind: "internal",
          asset: "ETH",
          qty: "0",
          price: null,
          quoteCcy: "USD",
          onChain: true,
          feeType: "network",
          feeAsset: "ETH",
          feeAmountMinor: 210_000,
          feeDecimals: 9,
          feeSide: "paid_by_casp",
          relatedId: deal.id,
        }),
      }),
    );
    assert.equal(gas.relatedId, deal.id);
    assert.equal(gas.vatApplicable, false);
    assert.equal(gas.feeSide, "paid_by_casp");
  });
});

test("AM-2026 rejects cash desk above 300,000 AMD and a full card number", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine);
    const base = {
      ...bankBuy,
      primarySubjectId: person.meta.id,
      providedRail: "cash_desk",
      sourceOfFunds: "savings",
    };
    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({ ...base, providedAmountMinor: 30_000_001 }),
      }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({
          ...base,
          providedAmountMinor: 10_000_000,
          providedRailRef: "4111111111111111",
        }),
      }),
      "VALIDATION",
    );
    const ok = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          ...base,
          providedAmountMinor: 30_000_000,
          providedRailRef: "R-100",
        }),
      }),
    );
    assert.equal(ok.providedRail, "cash_desk");
  });
});

test("two assets require an FX rate string", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    await recordRate(engine);
    const {
      fxFrom: _a,
      fxTo: _b,
      fxRateNum: _c,
      fxSource: _d,
      ...rest
    } = bankBuy;
    expectFail(
      await engine.invoke("tx.post", {
        tx: txInput({ ...rest, primarySubjectId: person.meta.id }),
      }),
      "REQUIRED",
    );
  });
});
