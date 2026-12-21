import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

// The deal form's pure helpers, bundled the way test/i18n.test.mjs does.
const root = fileURLToPath(new URL("../", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: root,
  stdin: {
    contents: `
    export {newDealForm, switchType, toDeal, withUniqueRowIds, dealFormFrom, applyOrderPrefill} from "./src/renderer/src/screens/Transactions/deal/deal-form";
    export {ledgerRuleIssues, fieldLabel} from "./src/renderer/src/screens/Transactions/deal/deal-issues";
    export {calculateDeal} from "@apollo/engine/deal";
  `,
    resolveDir: root,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});
const m = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);

const TYPES = ["buy", "sell", "exchange", "consultancy"];
const fresh = () =>
  m.newDealForm({ tz: "Asia/Yerevan", customerId: "c", valuationCcy: "AMD" });
const ids = (f) => [...f.gives, ...f.receives, ...f.services].map((r) => r.id);
const duplicateIssues = (f) =>
  m
    .calculateDeal(m.toDeal(f, "+04:00").deal, { defaultVatRateBps: 2000 })
    .issues.filter((i) => i.field.endsWith(".id"));

test("row ids stay unique across every sequence of type switches", () => {
  for (const a of TYPES)
    for (const b of TYPES)
      for (const c of TYPES) {
        const f = m.switchType(m.switchType(m.switchType(fresh(), a), b), c);
        const all = ids(f);
        assert.equal(new Set(all).size, all.length, `${a} → ${b} → ${c}`);
        assert.deepEqual(duplicateIssues(f), [], `${a} → ${b} → ${c}`);
      }
});

test("a fresh exchange has one empty row on each side", () => {
  const f = m.switchType(fresh(), "exchange");
  assert.equal(f.gives.length, 1);
  assert.equal(f.receives.length, 1);
  assert.notEqual(f.gives[0].id, f.receives[0].id);
});

test("duplicate ids from a draft or an order are replaced, first one kept", () => {
  const f = fresh();
  const row = f.receives[0];
  const dup = {
    ...f,
    type: "exchange",
    gives: [{ ...row }],
    receives: [row, { ...row }],
  };
  const fixed = m.withUniqueRowIds(dup);
  assert.equal(fixed.gives[0].id, row.id);
  const all = ids(fixed);
  assert.equal(new Set(all).size, 3);
  const prefilled = m.applyOrderPrefill(
    fresh(),
    {
      type: "exchange",
      valuationCcy: "AMD",
      customerId: "c",
      operatorId: null,
      dueDate: null,
      gives: [{ asset: "USDT", network: "tron", qty: "1", rate: "400" }],
      receives: [
        { asset: "USDT", network: "ethereum", qty: "1", rate: "400" },
        { asset: "USDT", network: "tron", qty: "1", rate: "400" },
      ],
      services: [],
    },
    "Asia/Yerevan",
  );
  assert.equal(new Set(ids(prefilled)).size, 3);
});

test("issue labels never show a raw path", () => {
  const t = (k, v) => (v ? `${k}${JSON.stringify(v)}` : k);
  assert.equal(
    m.fieldLabel("deal.receives.0.id", t),
    'deal.receives · deal.row{"n":1}',
  );
});

test("source of funds, cash desk and CBA rate rules are listed before posting", () => {
  const f = fresh();
  Object.assign(f.receives[0], {
    asset: "USDT",
    network: "tron",
    qty: "1000",
    rate: "400",
  });
  f.fiatMethod = "bank_transfer";
  const calc = () => {
    const { deal } = m.toDeal(f, "+04:00");
    return m.calculateDeal(deal, { defaultVatRateBps: 2000 });
  };
  const amPack = {
    id: "AM-2026",
    quoteCcy: "AMD",
    rules: {
      referenceRate: {
        quoteCcy: "AMD",
        source: "cba_manual",
        requiredForQuoteCcys: ["AMD"],
      },
      economics: {
        vatRateBpsDefault: 2000,
        cashDesk: { ccy: "AMD", capMinor: 30_000_000, decimals: 2 },
        valuationCcys: ["AMD", "USD"],
      },
    },
  };
  const rules = (missing = new Set()) => {
    const c = calc();
    return m
      .ledgerRuleIssues(c.deal, c.totals, {
        pack: amPack,
        missingRates: missing,
      })
      .map((i) => `${i.field}:${i.detail}`);
  };
  assert.deepEqual(rules(), ["deal.fiat.sourceOfFunds:source of funds"]);
  f.sourceOfFunds = "salary";
  assert.deepEqual(rules(), []);
  f.fiatMethod = "cash_desk"; // 400,000 AMD is over the 300,000 cap
  assert.deepEqual(rules(), ["deal.fiat.method:cashCap"]);
  f.receives[0].qty = "10";
  assert.deepEqual(rules(), []);
  assert.deepEqual(rules(new Set(["USDT"])), ["deal.receives.0.rate:cbaRate"]);
  f.valuationCcy = "USD";
  assert.deepEqual(rules(new Set(["USDT"])), ["deal.fiat.method:cashAmd"]);
});
