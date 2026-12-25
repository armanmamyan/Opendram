import assert from "node:assert/strict";
import test from "node:test";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";
import { parse } from "yaml";

const root = fileURLToPath(new URL("../", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: root,
  stdin: {
    contents: `
    export {searchLabels} from "./src/renderer/src/lib/search-labels";
    export {dictionaries, enumLabel, packLabel} from "./src/renderer/src/i18n";
    export {refRateText, REF_RATE_KEYS} from "./src/renderer/src/lib/ref-rate";
    export {localizedNaming} from "./src/renderer/src/lib/naming";
  `,
    resolveDir: root,
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
const {
  dictionaries,
  localizedNaming,
  searchLabels,
  enumLabel,
  packLabel,
  refRateText,
  REF_RATE_KEYS,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);

test("desktop translations cover the same keys and placeholders", () => {
  const vars = (text) =>
    [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const [locale, messages] of Object.entries(dictionaries)) {
    assert.deepEqual(
      Object.keys(messages).sort(),
      Object.keys(dictionaries.en).sort(),
    );
    for (const [key, text] of Object.entries(messages)) {
      assert.ok(text.trim(), key);
      assert.deepEqual(
        vars(text),
        vars(dictionaries.en[key]),
        locale + " " + key,
      );
      if (locale !== "hy") assert.doesNotMatch(text, /[Ա-ֆ]/, key);
      if (locale !== "ru") assert.doesNotMatch(text, /[А-Яа-яЁё]/, key);
    }
  }
});

test("device language replaces saved default names and retains custom names", () => {
  const saved = Object.freeze({
    subjects: "Customers",
    wallets: "Кошельки",
    transactions: "Գործարքներ",
    cases: "Custom reviews",
  });
  for (const [locale, dict] of Object.entries(dictionaries)) {
    const result = localizedNaming(saved, locale);
    for (const key of ["subjects", "wallets", "transactions"])
      assert.equal(result[key], dict["settings.naming." + key]);
    assert.equal(result.cases, saved.cases);
  }
});

test("search translates generated values but keeps names, amounts and wallet addresses intact", () => {
  for (const locale of Object.keys(dictionaries)) {
    const label = (value) => enumLabel(value, locale);
    const hit = (type, title, subtitle) =>
      searchLabels({ type, title, subtitle }, locale);
    assert.deepEqual(hit("subject", "active", "natural_person · need_docs"), {
      title: "active",
      subtitle: label("natural_person") + " · " + label("need_docs"),
    });
    assert.deepEqual(hit("wallet", "owner", "bitcoin · active"), {
      title: "owner",
      subtitle: "Bitcoin · active",
    });
    assert.deepEqual(hit("tx", "transfer_in 3.120 USDT", "open"), {
      title: label("transfer_in") + " 3.120 USDT",
      subtitle: "open",
    });
    assert.deepEqual(hit("case", "customer", "kyc_gap · in_review"), {
      title: "customer",
      subtitle: label("kyc_gap") + " · " + label("in_review"),
    });
  }
});

test("built-in packs, workspace steps and role descriptions use the selected language", () => {
  for (const [locale, messages] of Object.entries(dictionaries)) {
    const script = { hy: /[Ա-ֆ]/, ru: /[а-яё]/i, en: /[a-z]/i }[locale];
    for (const id of ["AM-2026", "CUSTOM", "GENERIC"])
      assert.match(packLabel(id, locale), script);
    assert.equal(packLabel("Org-specific", locale), "Org-specific");
    for (const group of [
      "step.team",
      "step.connect",
      "step.password",
      "step.invite",
      "guide.connect",
      "guide.invite",
      "guide.join",
      "guide.work",
      "detailsHint",
      "access.operator",
      "access.owner",
      "access.compliance",
    ]) {
      assert.match(messages["workspace." + group], script);
    }
  }
});

test("Supabase credential hints match the Dashboard in every language", () => {
  for (const dict of Object.values(dictionaries)) {
    assert.match(dict["workspace.keyHint"], /Settings → API Keys/);
    assert.match(dict["workspace.keyHint"], /sb_secret_/);
    assert.match(
      dict["workspace.error.INVALID_PROJECT_KEY"],
      /sb_publishable_/,
    );
    assert.match(dict["workspace.error.INVALID_SCOPED_PAT"], /sbp_fc/);
    assert.match(dict["workspace.tokenHint"], /Read and write/);
    for (const key of [
      "PAT_PERMISSION_DENIED",
      "PAT_REJECTED",
      "SETUP_EXPIRED",
    ]) {
      assert.ok(dict["workspace.error." + key]?.trim());
    }
  }
});

const packRules = (id) =>
  parse(
    readFileSync(`${root}packages/engine/resources/packs/${id}.yaml`, "utf8"),
  );
const translate = (locale) => (key, vars) => {
  let out = dictionaries[locale][key];
  for (const [k, v] of Object.entries(vars ?? {}))
    out = out.replaceAll(`{${k}}`, String(v));
  return out;
};
const RATE_VARS = { assets: "USDT", asset: "USDT", date: "D", rate: "390" };

test("AM-2026 rate copy reads as it always has", () => {
  const am = packRules("AM-2026");
  const text = (locale, key) =>
    refRateText(key, { t: translate(locale), pack: am, locale }, RATE_VARS);
  const expected = {
    en: {
      "nav.rates": "CBA rates",
      "rates.title": "CBA rates",
      "rates.rate": "AMD per unit",
      "rates.missingBanner": "Today's CBA rate is missing for USDT.",
      "tx.form.calcRate": "CBA calculation rate",
      "tx.form.perUnit": "AMD per USDT",
      "tx.form.rateMissing": "No CBA rate entered for D.",
      "tx.form.amdAtCalc": "At CBA rate",
      "orders.detail.cbaRate": "CBA rate when taken",
      "deal.refRate": "CBA rate 390 AMD · D",
      "deal.refRateStale": "CBA rate 390 AMD from D, the latest recorded",
      "deal.refRateMissing": "No CBA rate recorded for USDT on this date.",
      "deal.issue.cbaRate":
        "Record the CBA rate for this asset and date before creating.",
      "deal.detail.refRate": "CBA rate",
    },
    hy: {
      "nav.rates": "ԿԲ փոխարժեքներ",
      "rates.missingBanner": "Այսօրվա ԿԲ փոխարժեքը բացակայում է՝ USDT։",
      "tx.form.calcRate": "ԿԲ հաշվարկային փոխարժեք",
      "tx.form.perUnit": "Դրամ մեկ USDT-ի դիմաց",
      "deal.refRate": "ԿԲ փոխարժեք 390 AMD · D",
      "deal.refRateStale": "ԿԲ փոխարժեք 390 AMD՝ D, վերջին գրանցվածը",
    },
    ru: {
      "nav.rates": "Курсы ЦБ",
      "rates.missingBanner": "Не введён сегодняшний курс ЦБ для USDT.",
      "tx.form.calcRate": "Расчётный курс ЦБ",
      "tx.form.perUnit": "Драм за USDT",
      "deal.refRate": "Курс ЦБ 390 AMD · D",
      "deal.refRateStale": "Курс ЦБ 390 AMD от D, последний записанный",
    },
  };
  for (const [locale, lines] of Object.entries(expected))
    for (const [key, line] of Object.entries(lines))
      assert.equal(text(locale, key), line, `${locale} ${key}`);
  assert.equal(
    translate("en")("deal.issue.cashAmd", { ccy: "AMD" }),
    "The cash desk takes AMD only. Value this deal in AMD or pick another method.",
  );
});

test("other packs name their own rate and currency, never the CBA or AMD", () => {
  const cba = /CBA|Armenia|AMD|ԿԲ|դրամ(?!ապան)|ЦБ|Центральн|драм/i;
  // Every shipped pack but Armenia's, so a new pack is covered when it lands.
  const others = readdirSync(`${root}packages/engine/resources/packs`)
    .filter((f) => /^[A-Z].*(?<!\.template)\.yaml$/.test(f))
    .map((f) => f.replace(/\.yaml$/, ""))
    .filter((id) => id !== "AM-2026")
    .map(packRules);
  assert.ok(others.length >= 2);
  for (const locale of Object.keys(dictionaries)) {
    const read = (key, pack) =>
      refRateText(key, { t: translate(locale), pack, locale }, RATE_VARS);
    for (const pack of [...others, null])
      for (const key of REF_RATE_KEYS) {
        const line = read(key, pack);
        assert.doesNotMatch(line, cba, `${locale} ${key}`);
        assert.doesNotMatch(line, /[{}]/, `${locale} ${key}`);
      }
    for (const pack of others) {
      const rate = pack.rules.referenceRate;
      assert.equal(read("rates.title", pack), rate.label[locale]);
      assert.ok(read("deal.refRate", pack).includes(`390 ${rate.quoteCcy}`));
    }
  }
  // A label missing in the user's language falls back to English.
  const enOnly = {
    quoteCcy: "GEL",
    rules: {
      referenceRate: { quoteCcy: "GEL", source: "x", label: { en: "NBG" } },
    },
  };
  assert.equal(
    refRateText("rates.title", {
      t: translate("ru"),
      pack: enOnly,
      locale: "ru",
    }),
    "NBG",
  );
});
