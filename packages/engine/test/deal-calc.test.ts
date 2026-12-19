import assert from "node:assert/strict";
import test from "node:test";
import { idSchema } from "../src/schema/primitives.ts";
import {
  calculateDeal,
  dealDefaultVatRateBps,
  dealLedgerFields,
  dealSchema,
  lineValueMinor,
  majorToMinor,
  minorToMajor,
  newTxId,
  type Deal,
  type DealInput,
} from "../src/deal/index.ts";

/** AMD major units → minor (×100). */
const amd = (major: number) => major * 100;
const AM = { defaultVatRateBps: dealDefaultVatRateBps("AM-2026") };

function deal(over: Partial<DealInput>): Deal {
  return dealSchema.parse({
    version: 1,
    type: "buy",
    valuationCcy: "AMD",
    operator: { id: "op-1", name: "Ani Operator" },
    ...over,
  });
}

const custWallet = { kind: "customer_wallet", address: "TCustomer" } as const;
const coWallet = { kind: "company_wallet", address: "TCompany" } as const;
type Dest = NonNullable<DealInput["gives"]>[number]["destination"];
const row = (
  id: string,
  qty: string,
  rate: string,
  destination: Dest = custWallet,
  asset = "USDT",
  network = "tron",
) => ({ id, asset, network, qty, rate, destination });

/** Reimbursement 13,500 = 10,000 exchange + 3,500 network. */
const charges135 = {
  exchangeCommissionMinor: amd(10_000),
  networkCommissionMinor: amd(3_500),
};

test("deal calc · case 1 Buy: customer pays 11,350,600 AMD", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "buy",
      receives: [row("r1", "28000", "400")],
      charges: {
        ...charges135,
        companyCommission: { mode: "percent", input: "1" },
      },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  assert.deepEqual(issues, []);
  assert.equal(totals.grossMinor, amd(11_200_000));
  assert.equal(totals.reimbursementMinor, amd(13_500));
  assert.equal(totals.commissionBaseMinor, amd(11_200_000));
  assert.equal(totals.commissionMinor, amd(112_000));
  assert.equal(totals.compensationMinor, amd(125_500));
  assert.equal(totals.vatRateBps, 2000);
  assert.equal(totals.vatMinor, amd(25_100));
  assert.equal(totals.chargesMinor, amd(150_600));
  assert.equal(totals.payableMinor, amd(11_350_600));
  assert.equal(totals.payoutMinor, null);
  assert.equal(totals.differenceMinor, null);
});

test("deal calc · case 2 Sell: deduct 150,600, customer receives 11,049,400 AMD", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "sell",
      gives: [row("g1", "28000", "400", coWallet)],
      charges: {
        ...charges135,
        companyCommission: { mode: "percent", input: "1" },
      },
      fiat: { method: "bank_transfer" },
    }),
    AM,
  );
  assert.deepEqual(issues, []);
  assert.equal(totals.grossMinor, amd(11_200_000));
  assert.equal(totals.commissionMinor, amd(112_000));
  assert.equal(totals.vatMinor, amd(25_100));
  assert.equal(totals.chargesMinor, amd(150_600));
  assert.equal(totals.payoutMinor, amd(11_049_400));
  assert.equal(totals.payableMinor, null);
});

test("deal calc · case 3 Exchange: 12,500,000 each way, difference 0, charges 42,600", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "exchange",
      gives: [row("g1", "1", "12500000", coWallet, "BTC", "bitcoin")],
      receives: [row("r1", "31250", "400")],
      charges: {
        exchangeCommissionMinor: amd(8_000),
        networkCommissionMinor: amd(2_500),
        companyCommission: { mode: "percent", input: "0.2" },
      },
      fiat: { method: "bank_transfer", sourceOfFunds: "savings" },
    }),
    AM,
  );
  assert.deepEqual(issues, []);
  assert.equal(totals.givesMinor, amd(12_500_000));
  assert.equal(totals.receivesMinor, amd(12_500_000));
  assert.equal(totals.reimbursementMinor, amd(10_500));
  assert.equal(totals.commissionBaseMinor, amd(12_500_000));
  assert.equal(totals.commissionMinor, amd(25_000));
  assert.equal(totals.vatMinor, amd(7_100));
  assert.equal(totals.differenceMinor, 0);
  assert.equal(totals.higherSide, "equal");
  assert.equal(totals.chargesMinor, amd(42_600));
  // Charges are payable separately; the two sides are never added up.
  assert.equal(totals.payableMinor, amd(42_600));
  assert.equal(totals.fiatMinor, amd(42_600));
});

test("deal calc · case 4 Consultancy: customer pays 94,200 AMD", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "consultancy",
      services: [
        { id: "s1", name: "Tax structuring", priceMinor: amd(40_000) },
        { id: "s2", name: "Wallet setup", priceMinor: amd(25_000) },
      ],
      charges: charges135,
      fiat: { method: "bank_transfer", sourceOfFunds: "business" },
    }),
    AM,
  );
  assert.deepEqual(issues, []);
  assert.equal(totals.servicesMinor, amd(65_000));
  assert.equal(totals.grossMinor, amd(65_000));
  assert.equal(totals.reimbursementMinor, amd(13_500));
  assert.equal(totals.commissionMinor, 0);
  assert.equal(totals.vatBaseMinor, amd(78_500));
  assert.equal(totals.vatMinor, amd(15_700));
  assert.equal(totals.payableMinor, amd(94_200));
});

test("deal calc · unequal exchanges report the signed difference and the higher side", () => {
  const ex = (givesRate: string, receivesRate: string) =>
    calculateDeal(
      deal({
        type: "exchange",
        gives: [row("g1", "1000", givesRate, coWallet)],
        receives: [
          row("r1", "1000", receivesRate, custWallet, "USDC", "ethereum"),
        ],
        fiat: { method: "bank_transfer", sourceOfFunds: "savings" },
      }),
      { defaultVatRateBps: 0 },
    ).totals;
  const more = ex("400", "390");
  assert.equal(more.differenceMinor, amd(10_000));
  assert.equal(more.higherSide, "gives");
  const less = ex("390", "400");
  assert.equal(less.differenceMinor, -amd(10_000));
  assert.equal(less.higherSide, "receives");
  // The difference is never booked as commission or added to turnover.
  assert.equal(less.commissionMinor, 0);
  assert.equal(less.grossMinor, amd(390_000));
  assert.equal(less.chargesMinor, 0);
});

test("deal calc · USD lines round half-up and the gross sums the rounded lines", () => {
  assert.equal(lineValueMinor("1.005", "1"), 101);
  assert.equal(lineValueMinor("0.333", "0.5"), 17); // 16.65 cents
  assert.equal(lineValueMinor("0.123", "0.1"), 1); // 1.23 cents
  const { deal: out, totals } = calculateDeal(
    deal({
      type: "buy",
      valuationCcy: "USD",
      receives: [
        row("r1", "0.333", "0.5"),
        row("r2", "0.333", "0.5"),
        row("r3", "0.333", "0.5"),
      ],
      charges: {
        otherExpensesMinor: 1234,
        otherExpensesDescription: "courier",
      },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  // Unrounded 3 × 16.65 = 49.95 cents; printed rows 17 + 17 + 17 = 51.
  assert.deepEqual(
    out.receives.map((r) => r.valueMinor),
    [17, 17, 17],
  );
  assert.equal(totals.grossMinor, 51);
  // VAT 20 % of 12.34 = 2.468 → 2.47.
  assert.equal(totals.vatMinor, 247);
  assert.equal(totals.payableMinor, 51 + 1234 + 247);
});

test("deal calc · percent and fixed commission store mode, input, base and amount", () => {
  const percent = calculateDeal(
    deal({
      receives: [row("r1", "28000", "400")],
      charges: { companyCommission: { mode: "percent", input: "0.125" } },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  // 0.125 % of 11,200,000.00 = 14,000.00
  assert.deepEqual(percent.deal.charges.companyCommission, {
    mode: "percent",
    input: "0.125",
    baseMinor: amd(11_200_000),
    amountMinor: amd(14_000),
  });
  const fixed = calculateDeal(
    deal({
      receives: [row("r1", "28000", "400")],
      charges: { companyCommission: { mode: "fixed", input: "1400000" } },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  assert.deepEqual(fixed.deal.charges.companyCommission, {
    mode: "fixed",
    input: "1400000",
    baseMinor: amd(11_200_000),
    amountMinor: amd(14_000),
  });
  assert.equal(percent.totals.payableMinor, fixed.totals.payableMinor);
  // Percent rounds half-up: 1 % of 0.50 = 0.005 → 0.01.
  const tiny = calculateDeal(
    deal({
      valuationCcy: "USD",
      receives: [row("r1", "1", "0.5")],
      charges: { companyCommission: { mode: "percent", input: "1" } },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    { defaultVatRateBps: 0 },
  );
  assert.equal(tiny.totals.commissionMinor, 1);
  const bad = calculateDeal(
    deal({
      receives: [row("r1", "1", "1")],
      charges: { companyCommission: { mode: "fixed", input: "10.5" } },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  assert.ok(
    bad.issues.some((i) => i.field === "deal.charges.companyCommission.input"),
  );
});

test("deal calc · same asset on two networks is two rows that both count", () => {
  const {
    totals,
    issues,
    deal: out,
  } = calculateDeal(
    deal({
      receives: [
        row("r1", "1000", "400", custWallet, "USDT", "tron"),
        row("r2", "500", "401", custWallet, "USDT", "ethereum"),
      ],
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  assert.deepEqual(issues, []);
  assert.equal(totals.grossMinor, amd(400_000 + 200_500));
  const ledger = dealLedgerFields(out, totals);
  assert.equal(ledger.asset, "USDT");
  assert.equal(ledger.network, "tron");
  assert.equal(ledger.qty, "1000");
  assert.equal(ledger.notionalQuote, "600500.00");
});

test("deal calc · negative sell payout is reported, VAT default follows the pack", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "sell",
      gives: [row("g1", "1", "100", coWallet)],
      charges: { exchangeCommissionMinor: amd(500) },
      fiat: { method: "bank_transfer" },
    }),
    AM,
  );
  assert.equal(totals.payoutMinor, amd(100) - amd(500) - amd(100));
  assert.ok(issues.some((i) => i.field === "deal.totals.payoutMinor"));
  assert.equal(dealDefaultVatRateBps("GENERIC"), 0);
  const override = calculateDeal(
    deal({
      receives: [row("r1", "1", "100")],
      charges: { exchangeCommissionMinor: amd(100), vatRateBps: 0 },
      fiat: { method: "bank_transfer", sourceOfFunds: "salary" },
    }),
    AM,
  );
  assert.equal(override.totals.vatMinor, 0);
});

test("deal calc · incomplete drafts compute without throwing and list what posting needs", () => {
  const { totals, issues } = calculateDeal(
    deal({
      type: "exchange",
      operator: { id: null, name: "" },
      gives: [{ id: "g1", asset: "", network: "", qty: null, rate: null }],
      charges: { otherExpensesMinor: 100 },
    }),
    AM,
  );
  assert.equal(totals.givesMinor, 0);
  const fields = issues.map((i) => i.field);
  for (const f of [
    "deal.operator.name",
    "deal.receives",
    "deal.gives.0.asset",
    "deal.gives.0.network",
    "deal.gives.0.qty",
    "deal.gives.0.rate",
    "deal.gives.0.destination",
    "deal.charges.otherExpensesDescription",
    "deal.fiat.method",
  ])
    assert.ok(fields.includes(f), f);
  // Wrong-side destinations and payout rails are caught too.
  const wrong = calculateDeal(
    deal({
      type: "sell",
      gives: [row("g1", "1", "100", custWallet)],
      fiat: { method: "card" },
    }),
    AM,
  );
  assert.ok(
    wrong.issues.some((i) => i.field === "deal.gives.0.destination.kind"),
  );
  assert.ok(wrong.issues.some((i) => i.field === "deal.fiat.method"));
});

test("deal calc · minor/major helpers", () => {
  assert.equal(majorToMinor("11200000.50"), 1_120_000_050);
  assert.equal(majorToMinor("1.005"), 101);
  assert.equal(majorToMinor("x"), null);
  assert.equal(minorToMajor(1_120_000_050), "11200000.50");
  assert.equal(minorToMajor(-5), "-0.05");
});

test("deal ids · newTxId makes engine-valid, unique, time-ordered tx ids", () => {
  const a = newTxId(1_700_000_000_000);
  const b = newTxId(1_700_000_000_001);
  assert.ok(idSchema("tx").safeParse(a).success, a);
  assert.ok(a.slice(0, 13) < b.slice(0, 13));
  assert.notEqual(newTxId(), newTxId());
});
