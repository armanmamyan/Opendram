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
    export {dealPrefillFromOrder} from "./src/renderer/src/screens/Transactions/deal/order-prefill";
    export {packDealCcy, valuationCcyOptions} from "./src/renderer/src/screens/Transactions/deal/deal-ccy";
    export {packWarningText} from "./src/renderer/src/components/pack/pack-warnings";
    export {initialTxForm, buildTxPayload} from "./src/renderer/src/screens/Transactions/form/tx-form";
    export {orderQuoteCcy} from "./src/renderer/src/screens/Orders/rows";
    export {draftFromField, draftToField, entityFromValue, shownCustomFields, customFieldRequired} from "./src/renderer/src/components/pack/pack-catalog";
    export {dictionaries} from "./src/renderer/src/i18n";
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

// ---- packs: currency, VAT, custom fields, warnings ----

const tz = "Asia/Yerevan";
const txForm = (src, extra = {}) =>
  m.initialTxForm(src, {
    tz,
    subjectId: null,
    adjusting: false,
    quoteCcy: "AMD",
    vatRateBpsDefault: 2000,
    ...extra,
  });
const txPayload = (f, extra = {}) =>
  m.buildTxPayload(f, {
    offset: "+04:00",
    stablecoins: ["USDT"],
    extras: null,
    ...extra,
  });
const withFee = { feeAmount: "100", feeAsset: "AMD", vatApplicable: true };

test("a new row starts at the pack VAT rate and computes VAT from it", () => {
  const f = txForm(null);
  assert.equal(f.vatRateBps, "2000");
  const p = txPayload({ ...f, ...withFee });
  assert.equal(p.vatRateBps, 2000);
  assert.equal(p.vatAmountMinor, 2000);
  assert.equal(txForm(null, { vatRateBpsDefault: 0 }).vatRateBps, "0");
});

test("a blank VAT rate is never sent as 0, an explicit 0 is", () => {
  const f = { ...txForm(null), ...withFee };
  const blank = txPayload({ ...f, vatRateBps: " " });
  assert.ok(!("vatRateBps" in blank));
  assert.ok(!("vatAmountMinor" in blank));
  const cleared = txPayload({ ...f, vatRateBps: "" }, { editing: true });
  assert.equal(cleared.vatRateBps, null);
  assert.ok(!("vatAmountMinor" in cleared));
  const zero = txPayload({ ...f, vatRateBps: "0" });
  assert.equal(zero.vatRateBps, 0);
  assert.equal(zero.vatAmountMinor, 0);
});

test("a saved row keeps the VAT it was saved with", () => {
  const saved = {
    bookedAt: "2026-01-05T10:00:00+04:00",
    direction: "fee",
    feeAmountMinor: 10_000,
    feeDecimals: 2,
    feeType: "service",
    vatApplicable: true,
  };
  const kept = txForm({ ...saved, vatRateBps: 1800, vatAmountMinor: 1777 });
  const p = txPayload(kept, { editing: true });
  assert.equal(p.vatRateBps, 1800);
  assert.equal(p.vatAmountMinor, 1777);
  // Saved with a fee but no rate: nothing is filled in behind the user.
  assert.equal(txForm({ ...saved, vatRateBps: null }).vatRateBps, "");
  // A draft that has no fee yet gets the default for the fee added later.
  assert.equal(
    txForm({ bookedAt: saved.bookedAt, direction: "buy" }).vatRateBps,
    "2000",
  );
});

test("an order starts in the pack currency until the user types one", () => {
  assert.equal(m.orderQuoteCcy(null, { quoteCcy: "AMD" }), "AMD");
  assert.equal(m.orderQuoteCcy(null, { quoteCcy: "gel" }), "GEL");
  assert.equal(m.orderQuoteCcy(null, null), "USD");
  assert.equal(m.orderQuoteCcy("EUR", { quoteCcy: "AMD" }), "EUR");
  assert.equal(m.orderQuoteCcy("", { quoteCcy: "AMD" }), "");
});

const order = (extra) => ({
  side: "buy",
  subjectId: "c",
  operatorId: null,
  dueAt: null,
  asset: "USDT",
  network: "tron",
  qty: "10",
  quotedRate: "390",
  quoteCcy: "AMD",
  ...extra,
});

test("an order in an unsupported currency drops its rates and prices", () => {
  const same = m.dealPrefillFromOrder(order(), "AMD");
  assert.equal(same.valuationCcy, "AMD");
  assert.equal(same.receives[0].rate, "390");
  const usd = m.dealPrefillFromOrder(order({ quoteCcy: "usd" }), "AMD");
  assert.equal(usd.valuationCcy, "USD");
  assert.equal(usd.receives[0].rate, "390");
  const rub = m.dealPrefillFromOrder(order({ quoteCcy: "RUB" }), "GEL");
  assert.equal(rub.valuationCcy, "GEL");
  assert.equal(rub.receives[0].qty, "10");
  assert.equal(rub.receives[0].rate, null);
  const services = [{ id: "s", name: "Advice", price: "50" }];
  const consult = (quoteCcy) =>
    m.dealPrefillFromOrder(
      order({ side: "consultancy", services, quoteCcy }),
      "GEL",
    ).services;
  assert.deepEqual(consult("RUB"), [{ name: "Advice", priceMinor: null }]);
  assert.deepEqual(consult("GEL"), [{ name: "Advice", priceMinor: 5000 }]);
  assert.equal(
    m.dealPrefillFromOrder(order({ side: "transfer_in" }), "AMD"),
    null,
  );
});

test("deal currencies: pack default, pack list, and the one already in use", () => {
  assert.equal(m.packDealCcy({ quoteCcy: "gel" }), "GEL");
  assert.equal(m.packDealCcy({ quoteCcy: "RUB" }), "USD");
  assert.equal(m.packDealCcy(null), "USD");
  assert.deepEqual(m.valuationCcyOptions(["AMD", "USD"], ["AMD"]), [
    "AMD",
    "USD",
  ]);
  assert.deepEqual(m.valuationCcyOptions(["GEL", "USD"], ["AMD", "GEL"]), [
    "GEL",
    "USD",
    "AMD",
  ]);
  assert.deepEqual(m.valuationCcyOptions(undefined, []), [
    "AMD",
    "USD",
    "GEL",
    "EUR",
  ]);
});

test("saving a CUSTOM field keeps its entity, required, warning and kinds", () => {
  const lei = {
    key: "lei",
    entity: "subject",
    type: "string",
    options: undefined,
    label: { en: "LEI" },
    required: true,
    warnIfMissing: true,
    kinds: ["legal_entity"],
  };
  assert.deepEqual(m.draftToField(m.draftFromField(lei)), lei);
  const plain = {
    key: "tag",
    entity: "wallet",
    type: "string",
    options: undefined,
    label: { en: "Tag" },
  };
  assert.deepEqual(m.draftToField(m.draftFromField(plain)), plain);
  assert.equal(m.entityFromValue("wallet"), "wallet");
  assert.equal(m.entityFromValue("tx"), "tx");
  assert.equal(m.entityFromValue("subject"), "subject");
  // Kinds only mean something on a subject field.
  const moved = m.draftToField({ ...m.draftFromField(lei), entity: "tx" });
  assert.ok(!("kinds" in moved));
});

test("custom fields of the other kind show only when a value is stored", () => {
  const fields = [
    { key: "lei", entity: "subject", kinds: ["legal_entity"], required: true },
    { key: "place", entity: "subject" },
    { key: "memo", entity: "wallet", required: true },
  ];
  const keys = (kind, stored = {}) =>
    m.shownCustomFields(fields, "subject", { kind, stored }).map((f) => f.key);
  assert.deepEqual(keys("natural_person"), ["place"]);
  assert.deepEqual(keys("legal_entity"), ["lei", "place"]);
  assert.deepEqual(keys("natural_person", { lei: "X" }), ["lei", "place"]);
  assert.deepEqual(
    m.shownCustomFields(fields, "wallet").map((f) => f.key),
    ["memo"],
  );
  assert.equal(m.customFieldRequired(fields[0], "legal_entity"), true);
  assert.equal(m.customFieldRequired(fields[0], "natural_person"), false);
  assert.equal(m.customFieldRequired(fields[2]), true);
});

test("pack warnings name a few fields and count the rest", () => {
  const t = (k, v) =>
    m.dictionaries.en[k].replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const pack = {
    customFields: ["a", "b", "c", "d"].map((key) => ({
      key,
      entity: "tx",
      type: "string",
      label: { en: key.toUpperCase(), ru: `ру-${key}` },
    })),
  };
  const w = (field, id = field) => ({
    entity: "tx",
    field,
    id,
    message: "raw",
  });
  assert.equal(m.packWarningText([], pack, "en", t), null);
  assert.equal(m.packWarningText(undefined, pack, "en", t), null);
  const one = m.packWarningText([w("extras.a")], pack, "ru", t);
  assert.match(one, /1/);
  assert.match(one, /ру-a/);
  assert.doesNotMatch(one, /more/);
  const many = m.packWarningText(
    ["a", "b", "c", "d"].map((k) => w(`extras.${k}`)).concat(w("extras.zz")),
    pack,
    "en",
    t,
  );
  assert.match(many, /5/);
  assert.match(many, /A, B, C/);
  assert.match(many, /\+2 more/);
  const cdd = m.packWarningText(
    [w("notionalQuote", "occasionalTx:GEL")],
    pack,
    "en",
    t,
  );
  assert.match(cdd, /due diligence/);
});
