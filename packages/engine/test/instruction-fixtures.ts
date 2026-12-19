import type { Engine } from "../src/protocol/engine.ts";
import { personAndWallets, recordRate, unwrap } from "./helpers.ts";

/** Fixtures for the customer instruction: the plan's four acceptance cases in AMD. */

export const amd = (major: number) => major * 100;
export const BOOKED = "2026-09-02T13:50:00+04:00";

export async function setupInstructionOrg(engine: Engine) {
  return unwrap(
    await engine.invoke("org.update", {
      legalName: "Test Desk LLC",
      address: "1 Abovyan St, Yerevan 0001, Armenia",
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
          ccy: "AMD",
        },
        {
          id: "ACC-USD",
          label: "USD",
          bank: "Test Bank",
          account: "157000000001",
          ccy: "USD",
        },
      ],
    }),
  );
}

export async function instructionParties(engine: Engine) {
  await setupInstructionOrg(engine);
  const { person, w1, w2 } = await personAndWallets(engine);
  const treasury = unwrap(
    await engine.invoke("wallet.upsert", {
      wallet: {
        chain: "tron",
        address: "TCompanyTreasury000000000000000009",
        label: "Treasury",
        organization: true,
      },
    }),
  );
  await recordRate(engine, "USDT", "2026-09-02", "401.50");
  return { person, w1, w2, treasury };
}

type Parties = Awaited<ReturnType<typeof instructionParties>>;

const operator = { id: "test", name: "Ani Operator" };
const charges = {
  exchangeCommissionMinor: amd(10_000),
  networkCommissionMinor: amd(3_500),
  companyCommission: { mode: "percent", input: "1" },
};

/** Form 1: buy 28,000 USDT at 400 → pays 11,350,600. */
export function buyDeal(p: Parties, over: Record<string, unknown> = {}) {
  return {
    version: 1,
    type: "buy",
    valuationCcy: "AMD",
    operator,
    dueAt: "2026-09-03T18:00:00+04:00",
    receives: [
      {
        id: "r1",
        asset: "USDT",
        network: "tron",
        qty: "28000",
        rate: "400",
        destination: { kind: "customer_wallet", walletId: p.w2.meta.id },
      },
    ],
    charges,
    fiat: {
      method: "bank_transfer",
      destination: "company_account",
      accountRef: "ACC-AMD",
      railRef: "PAY-2026-0902-01",
      sourceOfFunds: "salary",
    },
    customerComment: "Deliver in two parts if needed.",
    ...over,
  };
}

/** Form 2: sell 28,000 USDT at 400 → receives 11,049,400. */
export function sellDeal(p: Parties, over: Record<string, unknown> = {}) {
  return {
    version: 1,
    type: "sell",
    valuationCcy: "AMD",
    operator,
    dueAt: "2026-09-03T18:00:00+04:00",
    gives: [
      {
        id: "g1",
        asset: "USDT",
        network: "tron",
        qty: "28000",
        rate: "400",
        destination: { kind: "company_wallet", walletId: p.treasury.meta.id },
      },
    ],
    charges,
    fiat: {
      method: "bank_transfer",
      destination: "customer_account",
      accountRef: "Ameria ****4411",
    },
    customerComment: "",
    ...over,
  };
}

/** Form 3: exchange 1 BTC for 31,250 USDT on two networks, 12,500,000 each way. */
export function exchangeDeal(p: Parties, over: Record<string, unknown> = {}) {
  return {
    version: 1,
    type: "exchange",
    valuationCcy: "AMD",
    operator,
    gives: [
      {
        id: "g1",
        asset: "BTC",
        network: "bitcoin",
        qty: "1",
        rate: "12500000",
        sourceWalletId: p.w1.meta.id,
        destination: { kind: "company_wallet", walletId: p.treasury.meta.id },
      },
    ],
    receives: [
      {
        id: "r1",
        asset: "USDT",
        network: "tron",
        qty: "20000",
        rate: "400",
        destination: { kind: "customer_wallet", walletId: p.w2.meta.id },
      },
      {
        id: "r2",
        asset: "USDT",
        network: "ethereum",
        qty: "11250",
        rate: "400",
        destination: {
          kind: "customer_wallet",
          address: "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed",
        },
      },
    ],
    charges: {
      exchangeCommissionMinor: amd(8_000),
      networkCommissionMinor: amd(2_500),
      companyCommission: { mode: "percent", input: "0.2" },
    },
    fiat: { method: "bank_transfer", sourceOfFunds: "savings" },
    ...over,
  };
}

/** Form 4: consultancy, 65,000 of services → pays 94,200. */
export function consultancyDeal(
  _p: Parties,
  over: Record<string, unknown> = {},
) {
  return {
    version: 1,
    type: "consultancy",
    valuationCcy: "AMD",
    operator,
    services: [
      { id: "s1", name: "Tax structuring", priceMinor: amd(40_000) },
      { id: "s2", name: "Wallet setup", priceMinor: amd(25_000) },
    ],
    charges: {
      exchangeCommissionMinor: amd(10_000),
      networkCommissionMinor: amd(3_500),
    },
    fiat: { method: "cash_desk", sourceOfFunds: "business" },
    ...over,
  };
}

export async function postDeal(
  engine: Engine,
  p: Parties,
  deal: unknown,
  extra: Record<string, unknown> = {},
) {
  return unwrap(
    await engine.invoke("tx.post", {
      tx: {
        bookedAt: BOOKED,
        primarySubjectId: p.person.meta.id,
        deal,
        ...extra,
      },
    }),
  );
}
