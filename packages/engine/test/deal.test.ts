import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { Engine } from "../src/protocol/engine.ts";
import { newId } from "../src/vault/ids.ts";
import { newTxId } from "../src/deal/index.ts";
import {
  approveKyc,
  expectFail,
  personAndWallets,
  recordRate,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

const amd = (major: number) => major * 100;
const BOOKED = "2026-09-02T13:50:00+04:00";

async function companyWallet(engine: Engine) {
  return unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "tron",
        address: "TCompanyTreasury000000000000000009",
        label: "Treasury",
        organization: true,
      },
    }),
  );
}

/** Buy 28,000 USDT at 400 AMD = 11,200,000 AMD (acceptance case 1). */
function buyDeal(toWalletId: string, over: Record<string, unknown> = {}) {
  return {
    version: 1,
    type: "buy",
    valuationCcy: "AMD",
    operator: { id: "test", name: "Ani Operator" },
    dueAt: "2026-09-03T18:00:00+04:00",
    receives: [
      {
        id: "r1",
        asset: "USDT",
        network: "tron",
        qty: "28000",
        rate: "400",
        destination: { kind: "customer_wallet", walletId: toWalletId },
      },
    ],
    charges: {
      exchangeCommissionMinor: amd(10_000),
      networkCommissionMinor: amd(3_500),
      companyCommission: { mode: "percent", input: "1" },
    },
    fiat: {
      method: "bank_transfer",
      destination: "company_account",
      accountRef: "ACC-AMD",
      sourceOfFunds: "salary",
    },
    customerComment: "Deliver in two parts if needed.",
    ...over,
  };
}

async function setupOrg(engine: Engine) {
  return unwrap(
    await engine.invoke("org.update", {
      legalName: "Test Desk LLC",
      address: "1 Abovyan St, Yerevan",
      taxId: "01234567",
      registrationNumber: "CASP-0001",
      phone: "+374 10 000000",
      email: "desk@example.test",
      companyAccounts: [
        {
          id: "ACC-AMD",
          label: "Main AMD",
          bank: "Test Bank",
          account: "1570000000000000",
          ccy: "amd",
        },
        {
          label: "USD",
          bank: "Test Bank",
          account: "157000000001",
          ccy: "USD",
        },
      ],
    }),
  );
}

test("deal: draft before KYC, stable id, engine recalculates and snapshots on posting", async () => {
  await withVault(async ({ engine }) => {
    await setupOrg(engine);
    const { person, w2 } = await personAndWallets(engine, { approved: false });
    await recordRate(engine, "USDT", "2026-09-02", "401.50");

    // A deal-only input: the engine derives direction/asset/qty/… itself and
    // overwrites the totals the client sent.
    const draft = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: {
          bookedAt: BOOKED,
          primarySubjectId: person.meta.id,
          note: "internal: regular client",
          deal: { ...buyDeal(w2.meta.id), totals: { bogus: true } },
        },
      }),
    );
    assert.equal(draft.direction, "buy");
    assert.equal(draft.asset, "USDT");
    assert.equal(draft.qty, "28000");
    assert.equal(draft.deal?.totals?.payableMinor, amd(11_350_600));
    assert.equal(draft.deal?.receives[0]?.valueMinor, amd(11_200_000));
    assert.equal(draft.deal?.receives[0]?.referenceRate?.rate, "401.50");
    assert.equal(draft.deal?.snapshot, undefined);

    // Re-saving keeps the id; posting is gated by KYC.
    const again = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: {
          id: draft.id,
          bookedAt: BOOKED,
          primarySubjectId: person.meta.id,
          deal: buyDeal(w2.meta.id),
        },
      }),
    );
    assert.equal(again.id, draft.id);
    expectFail(
      await engine.invoke("tx.post", { id: draft.id }),
      "KYC_NOT_APPROVED",
    );
    await approveKyc(engine, person.meta.id);

    const posted = unwrap(await engine.invoke("tx.post", { id: draft.id }));
    assert.equal(posted.id, draft.id);
    assert.equal(posted.status, "posted");
    const d = posted.deal!;
    const t = d.totals!;
    assert.equal(t.grossMinor, amd(11_200_000));
    assert.equal(t.chargesMinor, amd(150_600));
    assert.equal(t.payableMinor, amd(11_350_600));
    // Ledger-field mirror.
    assert.equal(posted.quoteCcy, "AMD");
    assert.equal(posted.price, "400");
    assert.equal(posted.txRateNum, "400");
    assert.equal(posted.notionalQuote, "11200000.00");
    assert.equal(posted.network, "tron");
    assert.equal(posted.toWalletId, w2.meta.id);
    assert.equal(posted.calcRateNum, "401.50");
    assert.equal(posted.providedAsset, "AMD");
    assert.equal(posted.providedAmountMinor, amd(11_350_600));
    assert.equal(posted.providedRail, "bank_transfer");
    assert.equal(posted.sourceOfFunds, "salary");
    assert.equal(posted.feeType, "commission");
    assert.equal(posted.feeAmountMinor, amd(125_500));
    assert.equal(posted.vatAmountMinor, amd(25_100));
    assert.equal(posted.vatRateBps, 2000);
    assert.equal(posted.disbursedAmountMinor, undefined);
    // Wallet address filled from the record; snapshot frozen.
    assert.equal(d.receives[0]!.destination!.address, w2.meta.address);
    const snap = d.snapshot!;
    assert.equal(snap.customer?.displayName, "Test Person");
    assert.equal(snap.customer?.kycStatus, "approved");
    assert.equal(snap.customer?.localNo, person.meta.localNo);
    assert.equal(snap.operator.name, "Ani Operator");
    assert.equal(snap.org.legalName, "Test Desk LLC");
    assert.equal(snap.org.taxId, "01234567");
    assert.deepEqual(
      snap.org.accounts.map((a) => a.id),
      ["ACC-AMD"],
    );
    assert.equal(snap.referenceRates[0]?.rate, "401.50");
    assert.equal(snap.referenceRates[0]?.movementId, "r1");
    assert.equal(posted.operational.signature.signed, false);
    assert.equal(posted.operational.settlement.overall, "none");

    // Later changes to the customer, org and rates do not touch the posted row.
    unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          id: person.meta.id,
          kind: "natural_person",
          displayName: "Renamed",
        },
      }),
    );
    unwrap(await engine.invoke("org.update", { legalName: "Other LLC" }));
    await recordRate(engine, "USDT", "2026-09-02", "399.00");
    const reread = unwrap(await engine.invoke("tx.get", { id: posted.id }));
    assert.ok(!("isDraft" in reread));
    assert.equal(reread.deal?.snapshot?.customer?.displayName, "Test Person");
    assert.equal(reread.deal?.snapshot?.org.legalName, "Test Desk LLC");
    assert.equal(reread.deal?.receives[0]?.referenceRate?.rate, "401.50");
    assert.equal(reread.hash, posted.hash);
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("deal: a direct post with a client id cannot create a second row on retry", async () => {
  await withVault(async ({ engine }) => {
    await setupOrg(engine);
    const { person, w2 } = await personAndWallets(engine);
    await recordRate(engine, "USDT");
    const id = newTxId();
    const tx = {
      id,
      bookedAt: BOOKED,
      primarySubjectId: person.meta.id,
      deal: buyDeal(w2.meta.id),
    };
    const posted = unwrap(await engine.invoke("tx.post", { tx }));
    assert.equal(posted.id, id);
    expectFail(await engine.invoke("tx.post", { tx }), "TX_ALREADY_POSTED");
    expectFail(
      await engine.invoke("tx.draft.save", { tx }),
      "TX_ALREADY_POSTED",
    );
    const rows = unwrap(await engine.invoke("tx.list", undefined));
    assert.equal(rows.filter((r) => r.id === id).length, 1);
    assert.equal(rows.length, 1);
  });
});

test("deal: sell with a negative payout saves as a draft but cannot post", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine);
    const treasury = await companyWallet(engine);
    const deal = {
      version: 1,
      type: "sell",
      valuationCcy: "USD",
      operator: { id: null, name: "Guest" },
      gives: [
        {
          id: "g1",
          asset: "BTC",
          network: "bitcoin",
          qty: "0.001",
          rate: "60000",
          destination: { kind: "company_wallet", walletId: treasury.meta.id },
        },
      ],
      charges: { exchangeCommissionMinor: 10_000 },
      fiat: { method: "bank_transfer" },
    };
    const draft = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: { bookedAt: BOOKED, primarySubjectId: person.meta.id, deal },
      }),
    );
    // 60.00 USD − (100.00 + 20 % VAT) = −60.00
    assert.equal(draft.deal?.totals?.payoutMinor, 6_000 - 10_000 - 2_000);
    const fail = await engine.invoke("tx.post", { id: draft.id });
    expectFail(fail, "VALIDATION");
    assert.equal(!fail.ok && fail.field, "deal.totals.payoutMinor");

    // Fixing the charges lets it post; the payout mirrors into disbursed*.
    const fixed = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: {
          id: draft.id,
          bookedAt: BOOKED,
          primarySubjectId: person.meta.id,
          deal: { ...deal, charges: { exchangeCommissionMinor: 500 } },
        },
      }),
    );
    const posted = unwrap(await engine.invoke("tx.post", { id: fixed.id }));
    assert.equal(posted.direction, "sell");
    assert.equal(posted.quoteCcy, "USD");
    assert.equal(posted.txRateNum, undefined);
    assert.equal(posted.disbursedAsset, "USD");
    assert.equal(posted.disbursedAmountMinor, 6_000 - 500 - 100);
    assert.equal(posted.disbursedRail, "bank_transfer");
    assert.equal(posted.providedAmountMinor, undefined);
    assert.equal(posted.toWalletId, treasury.meta.id);
    // AM-2026 default VAT applies to the USD deal too: 20 % of 5.00.
    assert.equal(posted.deal?.totals?.vatMinor, 100);
  });
});

test("deal: posting checks wallets, destinations, company accounts and CBA rates", async () => {
  await withVault(async ({ engine }) => {
    await setupOrg(engine);
    const { person, w1, w2 } = await personAndWallets(engine);
    const treasury = await companyWallet(engine);
    const post = (deal: unknown) =>
      engine.invoke("tx.post", {
        tx: { bookedAt: BOOKED, primarySubjectId: person.meta.id, deal },
      });

    // No CBA rate for USDT yet.
    const noRate = await post(buyDeal(w2.meta.id));
    expectFail(noRate, "RATE_MISSING");
    assert.equal(!noRate.ok && noRate.field, "deal.receives.0.referenceRate");
    await recordRate(engine, "USDT");

    const fieldOf = (r: { ok: boolean; field?: string | null }) =>
      r.ok ? null : r.field;
    // Customer delivery to an organization wallet.
    const toOrg = await post(buyDeal(treasury.meta.id));
    expectFail(toOrg, "VALIDATION");
    assert.equal(fieldOf(toOrg), "deal.receives.0.destination.walletId");
    // Unknown wallet.
    const unknown = await post(buyDeal(newId("wallet")));
    expectFail(unknown, "NOT_FOUND");
    assert.equal(fieldOf(unknown), "deal.receives.0.destination.walletId");
    // Company account that is not in the org list.
    const wrongAccount = await post(
      buyDeal(w2.meta.id, {
        fiat: {
          method: "bank_transfer",
          destination: "company_account",
          accountRef: "ACC-NOPE",
          sourceOfFunds: "salary",
        },
      }),
    );
    expectFail(wrongAccount, "NOT_FOUND");
    assert.equal(fieldOf(wrongAccount), "deal.fiat.accountRef");
    // Fiat-in rail without source of funds is still enforced by the economics rules.
    const noSof = await post(
      buyDeal(w2.meta.id, { fiat: { method: "bank_transfer" } }),
    );
    expectFail(noSof, "REQUIRED");
    assert.equal(fieldOf(noSof), "sourceOfFunds");
    // AM-2026 cash-desk cap still applies through the mirrored provided leg.
    const cash = await post(
      buyDeal(w2.meta.id, {
        fiat: { method: "cash_desk", sourceOfFunds: "salary" },
      }),
    );
    expectFail(cash, "VALIDATION");
    assert.equal(!cash.ok && cash.field, "providedAmountMinor");
    // Full IBANs never go into an account reference.
    const iban = await post({
      ...buyDeal(w2.meta.id),
      receives: [
        {
          id: "r1",
          asset: "USDT",
          network: "tron",
          qty: "1",
          rate: "400",
          destination: {
            kind: "customer_account",
            accountRef: "AM12 3456 7890 1234 5678 90",
          },
        },
      ],
    });
    expectFail(iban, "VALIDATION");
    assert.equal(fieldOf(iban), "deal.receives.0.destination.accountRef");
    // A guest operator and an exchange with two networks of the same asset post fine.
    const ok = unwrap(
      await post({
        version: 1,
        type: "exchange",
        valuationCcy: "AMD",
        operator: { id: null, name: "Guest operator" },
        gives: [
          {
            id: "g1",
            asset: "BTC",
            network: "bitcoin",
            qty: "1",
            rate: "12500000",
            sourceWalletId: w1.meta.id,
            destination: { kind: "company_wallet", walletId: treasury.meta.id },
          },
        ],
        receives: [
          {
            id: "r1",
            asset: "USDT",
            network: "tron",
            qty: "20000",
            rate: "400",
            destination: { kind: "customer_wallet", walletId: w2.meta.id },
          },
          {
            id: "r2",
            asset: "USDT",
            network: "ethereum",
            qty: "11250",
            rate: "400",
            destination: { kind: "customer_wallet", address: "0xCustomer" },
          },
        ],
        charges: {
          exchangeCommissionMinor: amd(8_000),
          networkCommissionMinor: amd(2_500),
          companyCommission: { mode: "percent", input: "0.2" },
        },
        fiat: { method: "bank_transfer", sourceOfFunds: "savings" },
      }),
    );
    assert.equal(ok.direction, "exchange");
    assert.equal(ok.asset, "BTC");
    assert.equal(ok.assetOut, "USDT");
    assert.equal(ok.qtyOut, "20000");
    assert.equal(ok.fromWalletId, w1.meta.id);
    assert.equal(ok.toWalletId, w2.meta.id);
    assert.equal(ok.notionalQuote, "12500000.00");
    assert.equal(ok.deal?.totals?.differenceMinor, 0);
    assert.equal(ok.deal?.totals?.chargesMinor, amd(42_600));
    assert.equal(ok.providedAmountMinor, amd(42_600));
    // Every wallet the deal touches is linked to the row.
    const treasuryTxs = unwrap(
      await engine.invoke("tx.list", { walletId: treasury.meta.id }),
    );
    assert.deepEqual(
      treasuryTxs.map((x) => x.id),
      [ok.id],
    );
  });
});

test("deal: consultancy posts behind the KYC gate and is not crypto turnover", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const tx = {
      bookedAt: BOOKED,
      primarySubjectId: person.meta.id,
      deal: {
        version: 1,
        type: "consultancy",
        valuationCcy: "AMD",
        operator: { id: "test", name: "Ani Operator" },
        services: [
          { id: "s1", name: "Tax structuring", priceMinor: amd(40_000) },
          { id: "s2", name: "Wallet setup", priceMinor: amd(25_000) },
        ],
        charges: {
          exchangeCommissionMinor: amd(10_000),
          networkCommissionMinor: amd(3_500),
        },
        fiat: { method: "cash_desk", sourceOfFunds: "business" },
      },
    };
    expectFail(await engine.invoke("tx.post", { tx }), "KYC_NOT_APPROVED");
    await approveKyc(engine, person.meta.id);
    const posted = unwrap(await engine.invoke("tx.post", { tx }));
    assert.equal(posted.direction, "consultancy");
    assert.equal(posted.kind, "other");
    assert.equal(posted.asset, "AMD");
    assert.equal(posted.qty, "0");
    assert.equal(posted.price, null);
    assert.equal(posted.notionalQuote, null);
    assert.equal(posted.settlement, "cash");
    assert.equal(posted.providedAmountMinor, amd(94_200));
    assert.equal(posted.vatAmountMinor, amd(15_700));
    assert.equal(posted.deal?.totals?.payableMinor, amd(94_200));

    const md = unwrap(await engine.invoke("export.md", {}));
    const dir = path.isAbsolute(md.path)
      ? md.path
      : path.join(vaultPath, md.path);
    const text = await readFile(path.join(dir, "transactions.md"), "utf8");
    assert.ok(text.includes("consultancy"));
    unwrap(await engine.invoke("export.xlsx", {}));
    unwrap(await engine.invoke("export.pdf", {}));
    // The order queue and dashboard still read it.
    unwrap(await engine.invoke("order.queue", {}));
    unwrap(await engine.invoke("dashboard.stats", undefined));
  });
});

test("deal: signature and per-movement settlement live in transactions/events.jsonl", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    await setupOrg(engine);
    const { person, w2 } = await personAndWallets(engine);
    await recordRate(engine, "USDT");
    const deal = buyDeal(w2.meta.id, {
      receives: [
        {
          id: "r1",
          asset: "USDT",
          network: "tron",
          qty: "14000",
          rate: "400",
          destination: { kind: "customer_wallet", walletId: w2.meta.id },
        },
        {
          id: "r2",
          asset: "USDT",
          network: "ethereum",
          qty: "14000",
          rate: "400",
          destination: { kind: "customer_wallet", address: "0xCustomer" },
        },
      ],
    });
    const posted = unwrap(
      await engine.invoke("tx.post", {
        tx: { bookedAt: BOOKED, primarySubjectId: person.meta.id, deal },
      }),
    );
    const before = posted.hash;

    let state = unwrap(
      await engine.invoke("tx.signature.set", {
        txId: posted.id,
        signed: true,
      }),
    );
    assert.equal(state.signature.signed, true);
    assert.equal(state.signature.by, "test");
    state = unwrap(
      await engine.invoke("tx.signature.set", {
        txId: posted.id,
        signed: false,
      }),
    );
    assert.equal(state.signature.signed, false);

    state = unwrap(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "r1",
        status: "settled",
        transferRef: "0xabc",
      }),
    );
    assert.equal(state.settlement.overall, "partial");
    assert.equal(state.settlement.movements[0]?.transferRef, "0xabc");
    assert.equal(state.settlement.movements[1]?.status, "pending");
    state = unwrap(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "r2",
        status: "failed",
        note: "wrong network",
      }),
    );
    assert.equal(state.settlement.overall, "failed");
    expectFail(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "nope",
        status: "settled",
      }),
      "NOT_FOUND",
    );
    unwrap(
      await engine.invoke("tx.document.exported", {
        txId: posted.id,
        language: "hy",
      }),
    );

    // Adjust: new row recalculated and re-snapshotted; settlement follows the
    // money, the signature belongs to the old document; original untouched.
    const adjusted = unwrap(
      await engine.invoke("tx.adjust", {
        id: posted.id,
        changes: {
          deal: {
            ...deal,
            charges: {
              ...deal.charges,
              companyCommission: { mode: "fixed", input: "0" },
            },
          },
        },
        reason: "commission waived",
      }),
    );
    assert.equal(adjusted.status, "adjustment");
    assert.equal(adjusted.deal?.totals?.commissionMinor, 0);
    assert.equal(
      adjusted.deal?.totals?.payableMinor,
      amd(11_200_000 + 13_500 + 2_700),
    );
    assert.equal(adjusted.providedAmountMinor, amd(11_216_200));
    assert.ok(adjusted.deal?.snapshot);
    assert.equal(
      adjusted.operational.settlement.movements[0]?.status,
      "settled",
    );
    assert.equal(adjusted.operational.signature.signed, false);
    const original = unwrap(await engine.invoke("tx.get", { id: posted.id }));
    assert.ok(!("isDraft" in original));
    assert.equal(original.hash, before);
    assert.equal(original.replacedById, adjusted.id);
    assert.equal(original.deal?.totals?.payableMinor, amd(11_350_600));
    assert.equal(original.operational.documents.length, 1);

    // A replaced row and a void row accept no settlement.
    expectFail(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "r2",
        status: "settled",
      }),
      "TX_ALREADY_REPLACED",
    );
    unwrap(
      await engine.invoke("tx.settlement.update", {
        txId: adjusted.id,
        movementId: "r2",
        status: "settled",
      }),
    );
    const list = unwrap(await engine.invoke("tx.list", undefined));
    assert.equal(
      list.find((x) => x.id === adjusted.id)?.operational.settlement.overall,
      "settled",
    );
    const voided = unwrap(
      await engine.invoke("tx.void", { id: adjusted.id, reason: "test" }),
    );
    expectFail(
      await engine.invoke("tx.settlement.update", {
        txId: voided.id,
        movementId: "r1",
        status: "settled",
      }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("tx.signature.set", {
        txId: voided.id,
        signed: true,
      }),
      "VALIDATION",
    );

    // The log is hash-chained, separate from the tx chain, and reloads.
    const events = unwrap(
      await engine.invoke("tx.events.list", { txId: posted.id }),
    );
    assert.equal(events.length, 5);
    assert.equal(
      unwrap(await engine.invoke("tx.events.chain.verify", undefined)).ok,
      true,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
    const file = await readFile(
      path.join(vaultPath, "transactions", "events.jsonl"),
      "utf8",
    );
    assert.equal(file.trim().split("\n").length, 6);
    unwrap(await engine.invoke("vault.close", undefined));
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    const reopened = unwrap(await engine.invoke("tx.get", { id: adjusted.id }));
    assert.ok(!("isDraft" in reopened));
    assert.equal(reopened.operational.settlement.overall, "settled");
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
    assert.equal(
      unwrap(await engine.invoke("vault.stat", undefined))?.chainOk,
      true,
    );
    assert.equal(
      unwrap(await engine.invoke("tx.events.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("deal: plain transactions without a deal post as ledger rows", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine);
    const posted = unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    assert.equal(posted.deal, undefined);
    assert.ok(!("deal" in posted));
    assert.equal(posted.operational.settlement.overall, "none");
    expectFail(
      await engine.invoke("tx.settlement.update", {
        txId: posted.id,
        movementId: "r1",
        status: "settled",
      }),
      "VALIDATION",
    );
    // Signature works on any posted customer row.
    unwrap(
      await engine.invoke("tx.signature.set", {
        txId: posted.id,
        signed: true,
      }),
    );
    // A draft whose deal is removed posts as a plain ledger row.
    await recordRate(engine, "USDT");
    const d = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: {
          bookedAt: BOOKED,
          primarySubjectId: person.meta.id,
          deal: buyDeal(w1.meta.id),
        },
      }),
    );
    assert.equal(d.direction, "buy");
    unwrap(
      await engine.invoke("tx.draft.save", {
        tx: txInput({ id: d.id, primarySubjectId: person.meta.id, deal: null }),
      }),
    );
    const plain = unwrap(await engine.invoke("tx.post", { id: d.id }));
    assert.ok(!("deal" in plain));
    assert.equal(plain.asset, "BTC");
    assert.equal(plain.providedAmountMinor, undefined);
    assert.equal(plain.feeAmountMinor, undefined);
    assert.equal(plain.quoteCcy, "USD");
  });
});

test("org.update stores the details the customer document needs", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const stat = await setupOrg(engine);
    assert.equal(stat.org.address, "1 Abovyan St, Yerevan");
    assert.equal(stat.org.registrationNumber, "CASP-0001");
    assert.equal(stat.org.companyAccounts?.length, 2);
    assert.equal(stat.org.companyAccounts?.[0]?.ccy, "AMD");
    assert.match(stat.org.companyAccounts?.[1]?.id ?? "", /^ACC-/);
    const yaml = await readFile(
      path.join(vaultPath, "config", "org.yaml"),
      "utf8",
    );
    assert.ok(yaml.includes("CASP-0001"));
    // Clearing a value and the account list.
    const cleared = unwrap(
      await engine.invoke("org.update", { phone: "", companyAccounts: [] }),
    );
    assert.equal(cleared.org.phone, undefined);
    assert.equal(cleared.org.companyAccounts, undefined);
    assert.equal(cleared.org.taxId, "01234567");
    expectFail(
      await engine.invoke("org.update", {
        companyAccounts: [
          { id: "A", label: "x", bank: "b", account: "1", ccy: "AMD" },
          { id: "A", label: "y", bank: "b", account: "2", ccy: "AMD" },
        ],
      }),
      "VALIDATION",
    );
    unwrap(await engine.invoke("vault.close", undefined));
    const reopened = unwrap(
      await engine.invoke("vault.open", { path: vaultPath }),
    );
    assert.equal(reopened.org.taxId, "01234567");
  });
});
