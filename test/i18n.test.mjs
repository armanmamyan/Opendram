import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const { outputFiles } = buildSync({
  absWorkingDir: root,
  stdin: {
    contents: `
    export {searchLabels} from "./src/renderer/src/lib/search-labels";
    export {dictionaries, enumLabel, packLabel} from "./src/renderer/src/i18n";
    export {localizedNaming} from "./src/renderer/src/lib/naming";
  `,
    resolveDir: root,
  },
  bundle: true,
  format: "esm",
  platform: "browser",
  write: false,
});
const { dictionaries, localizedNaming, searchLabels, enumLabel, packLabel } =
  await import(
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
