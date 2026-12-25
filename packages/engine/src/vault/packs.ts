import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { LOCALES, type Locale } from "../schema/enums.ts";
import type {
  PackCustomField,
  PackCustomization,
  PackExportProfile,
  PackField,
  PackLabels,
  PackMetadata,
  PackOverride,
  PackResolved,
  PackRules,
  PackSubjectKind,
  PackTravelRuleEnforcement,
} from "../schema/pack.ts";
import { EngineError } from "../protocol/errors.ts";
import type { VaultPaths } from "./paths.ts";
import { exists } from "./fs.ts";
import { parseYaml, stringifyYaml } from "./frontmatter.ts";

export const KERNEL_ID = "_kernel";
/** New vaults default to the international desk; AM-2026 stays a one-click pick. */
export const DEFAULT_PACK_ID = "GENERIC";
export const GENERIC_ID = "GENERIC";
export const CUSTOM_ID = "CUSTOM";

const PACK_ID_RE = /^[A-Za-z_][A-Za-z0-9_-]{0,63}$/;
const FIELD_KEY_RE = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)*$/;
const CUSTOM_KEY_RE = /^[a-z][a-zA-Z0-9]*$/;

/** Built-in fields the CUSTOM editor may show or require. Not schema-locked cores. */
const CUSTOMIZABLE_FIELDS = new Set([
  "subject.patronymic",
  "subject.dob",
  "subject.nationality",
  "subject.residency",
  "subject.docType",
  "subject.docNumber",
  "subject.docCountry",
  "subject.docExpires",
  "subject.email",
  "subject.phone",
  "subject.address",
  "subject.taxId",
  "subject.legalName",
  "subject.registrationNumber",
  "tx.settlement",
  "tx.venue",
  "tx.notionalQuote",
  "tx.txRef",
  "tx.fee",
  "tx.note",
]);

const SUBJECT_BUILTIN = new Set([
  "displayName",
  "kind",
  "status",
  "risk",
  "residency",
  "kycLevel",
  "kycStatus",
  "verifiedAt",
  "expiresAt",
  "legalName",
  "firstName",
  "lastName",
  "patronymic",
  "dob",
  "nationality",
  "docType",
  "docNumber",
  "docCountry",
  "docExpires",
  "email",
  "phone",
  "address",
  "taxId",
  "registrationNumber",
  "notesTitle",
  "extras",
]);

const TX_BUILTIN = new Set([
  "bookedAt",
  "valueAt",
  "direction",
  "kind",
  "asset",
  "assetOut",
  "qty",
  "qtyOut",
  "price",
  "quoteCcy",
  "notionalQuote",
  "fee",
  "feeCcy",
  "settlement",
  "venue",
  "onChain",
  "txRef",
  "fromWalletId",
  "toWalletId",
  "primarySubjectId",
  "counterpartySubjectId",
  "note",
  "status",
  "replacesId",
  "extras",
  "providedAsset",
  "providedAmountMinor",
  "providedDecimals",
  "providedRail",
  "providedRailRef",
  "providedAccountRef",
  "disbursedAsset",
  "disbursedAmountMinor",
  "disbursedDecimals",
  "disbursedRail",
  "fxFrom",
  "fxTo",
  "fxRateNum",
  "fxRateAt",
  "fxSource",
  "sourceOfFunds",
  "sourceOfFundsText",
  "feeType",
  "feeAsset",
  "feeAmountMinor",
  "feeDecimals",
  "feeSide",
  "feeIncludedInProvided",
  "vatApplicable",
  "vatRateBps",
  "vatAmountMinor",
  "feeQuoteId",
  "relatedId",
  "railStatus",
]);
const SECTIONS = new Set([
  "identity",
  "kyc",
  "contact",
  "doc",
  "deal",
  "other",
]);

interface RawPackDoc {
  id: string;
  version?: number;
  name: string;
  jurisdiction: string;
  locale: string;
  timezone: string;
  quoteCcy: string;
  defaults?: Record<string, unknown>;
  fields?: Record<string, unknown>;
  labels?: Record<string, unknown>;
  enums?: Record<string, unknown>;
  exports?: {
    xlsx?: {
      subjects?: unknown;
      transactions?: unknown;
      wallets?: unknown;
    };
  };
  customFields?: unknown;
  rules?: unknown;
}

// Serverless builds embed the shipped YAML. Local vaults use the desktop resources.
declare const __OPENDRAM_PACKS__: Readonly<Record<string, string>>;
const embeddedPacks =
  typeof __OPENDRAM_PACKS__ === "undefined" ? undefined : __OPENDRAM_PACKS__;

async function shippedYaml(id: string): Promise<string> {
  if (embeddedPacks) {
    const yaml = embeddedPacks[`${id}.yaml`];
    if (yaml !== undefined) return yaml;
  } else {
    const file = path.join(packsDir(), `${id}.yaml`);
    if (await exists(file)) return fs.readFile(file, "utf8");
  }
  throw new EngineError("PACK_NOT_FOUND", { detail: id });
}

function packsDir(): string {
  const override = process.env.CASP_PACKS_DIR;
  if (override && override.length > 0) return override;
  return path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../resources/packs",
  );
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string");
}

function parseKinds(raw: unknown): PackSubjectKind[] | undefined {
  const kinds = asStringArray(raw).filter(
    (k): k is PackSubjectKind => k === "natural_person" || k === "legal_entity",
  );
  return kinds.length ? kinds : undefined;
}

function parsePackFields(raw: unknown): Record<string, PackField> {
  const out: Record<string, PackField> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!FIELD_KEY_RE.test(key)) continue;
    if (!value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const visible = v.visible === undefined ? true : v.visible === true;
    const required = v.required === true;
    const section =
      typeof v.section === "string" && SECTIONS.has(v.section)
        ? v.section
        : "other";
    const kinds = parseKinds(v.kinds);
    out[key] = { visible, required, section, ...(kinds ? { kinds } : {}) };
  }
  return out;
}

function parsePackLabels(raw: unknown): PackLabels {
  const out: PackLabels = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const rec = value as Record<string, unknown>;
    const entry: Partial<Record<Locale, string>> = {};
    for (const l of LOCALES) {
      const v = rec[l];
      if (typeof v === "string" && v.length > 0) entry[l] = v;
    }
    if (Object.keys(entry).length > 0) out[key] = entry;
  }
  return out;
}

function parsePackEnums(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const values = asStringArray(value).filter((v) => v.length > 0);
    if (values.length > 0) out[key] = values;
  }
  return out;
}

function parseLocaleLabel(raw: unknown): Partial<Record<Locale, string>> {
  const label: Partial<Record<Locale, string>> = {};
  if (!raw || typeof raw !== "object") return label;
  for (const l of LOCALES) {
    const lv = (raw as Record<string, unknown>)[l];
    if (typeof lv === "string" && lv) label[l] = lv;
  }
  return label;
}

function parseCustomFields(raw: unknown): PackCustomField[] {
  if (!Array.isArray(raw)) return [];
  const out: PackCustomField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const v = item as Record<string, unknown>;
    const key = typeof v.key === "string" ? v.key : "";
    const entity =
      v.entity === "tx" ? "tx" : v.entity === "wallet" ? "wallet" : "subject";
    const type = typeof v.type === "string" ? v.type : "string";
    if (!key || !FIELD_KEY_RE.test(key)) continue;
    if (!["string", "enum", "boolean", "decimal", "date"].includes(type))
      continue;
    const options = asStringArray(v.options);
    const label = parseLocaleLabel(v.label);
    const field: PackCustomField = {
      key,
      entity,
      type: type as PackCustomField["type"],
      options: options.length ? options : undefined,
      label: Object.keys(label).length ? label : { en: key },
    };
    if (v.required === true) field.required = true;
    if (v.warnIfMissing === true) field.warnIfMissing = true;
    const kinds = parseKinds(v.kinds);
    if (kinds) field.kinds = kinds;
    out.push(field);
  }
  return out;
}

function asPositiveInt(v: unknown): number | undefined {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined;
}

function parseThresholds(
  raw: unknown,
): Array<{ amount: number; ccy: string; label?: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ amount: number; ccy: string; label?: string }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const th = item as Record<string, unknown>;
    if (typeof th.amount !== "number" || typeof th.ccy !== "string") continue;
    out.push({
      amount: th.amount,
      ccy: th.ccy,
      ...(typeof th.label === "string" ? { label: th.label } : {}),
    });
  }
  return out;
}

function parsePackRules(raw: unknown): PackRules | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const v = raw as Record<string, unknown>;
  const rules: PackRules = {};

  if (v.regulator && typeof v.regulator === "object") {
    const r = v.regulator as Record<string, unknown>;
    if (typeof r.code === "string" && typeof r.name === "string")
      rules.regulator = { code: r.code, name: r.name };
  }

  if (v.referenceRate && typeof v.referenceRate === "object") {
    const r = v.referenceRate as Record<string, unknown>;
    if (typeof r.quoteCcy === "string" && typeof r.source === "string") {
      rules.referenceRate = {
        quoteCcy: r.quoteCcy,
        source: r.source,
        requiredForQuoteCcys: asStringArray(r.requiredForQuoteCcys),
        optional: r.optional === true ? true : undefined,
        label: parseLocaleLabel(r.label),
      };
      if (!rules.referenceRate.requiredForQuoteCcys?.length)
        delete rules.referenceRate.requiredForQuoteCcys;
      if (
        rules.referenceRate.label &&
        Object.keys(rules.referenceRate.label).length === 0
      )
        delete rules.referenceRate.label;
    }
  }

  if (v.economics && typeof v.economics === "object") {
    const e = v.economics as Record<string, unknown>;
    const economics: NonNullable<PackRules["economics"]> = {};
    const vat = asPositiveInt(e.vatRateBpsDefault);
    if (vat !== undefined) economics.vatRateBpsDefault = vat;
    if (e.cashDesk && typeof e.cashDesk === "object") {
      const c = e.cashDesk as Record<string, unknown>;
      if (
        typeof c.ccy === "string" &&
        typeof c.capMinor === "number" &&
        Number.isInteger(c.capMinor)
      ) {
        economics.cashDesk = {
          ccy: c.ccy,
          capMinor: c.capMinor,
          decimals: asPositiveInt(c.decimals),
        };
        if (economics.cashDesk.decimals === undefined)
          delete economics.cashDesk.decimals;
      }
    }
    const valuation = asStringArray(e.valuationCcys);
    if (valuation.length) economics.valuationCcys = valuation;
    if (Object.keys(economics).length) rules.economics = economics;
  }

  if (v.travelRule && typeof v.travelRule === "object") {
    const t = v.travelRule as Record<string, unknown>;
    const enforcement: PackTravelRuleEnforcement =
      t.enforcement === "block" ? "block" : "warn";
    const travel: NonNullable<PackRules["travelRule"]> = {
      enabled: t.enabled === true,
      enforcement,
      fields: asStringArray(t.fields),
    };
    if (!travel.fields?.length) delete travel.fields;
    const selfHosted = parseThresholds(t.selfHostedCheckThresholds);
    if (selfHosted.length) travel.selfHostedCheckThresholds = selfHosted;
    rules.travelRule = travel;
  }

  if (v.cdd && typeof v.cdd === "object") {
    const c = v.cdd as Record<string, unknown>;
    const thresholds = parseThresholds(c.occasionalTxThresholds);
    if (thresholds.length) rules.cdd = { occasionalTxThresholds: thresholds };
  }

  if (v.retention && typeof v.retention === "object") {
    const r = v.retention as Record<string, unknown>;
    const years = asPositiveInt(r.years);
    if (years !== undefined) {
      rules.retention = {
        years,
        extendableToYears: asPositiveInt(r.extendableToYears),
      };
      if (rules.retention.extendableToYears === undefined)
        delete rules.retention.extendableToYears;
    }
  }

  if (Array.isArray(v.riskFormIds))
    rules.riskFormIds = asStringArray(v.riskFormIds);

  if (typeof v.rejectUnknownCountry === "boolean")
    rules.rejectUnknownCountry = v.rejectUnknownCountry;

  if (v.exports && typeof v.exports === "object") {
    const e = v.exports as Record<string, unknown>;
    const profile = e.profile;
    if (profile === "cba" || profile === "generic" || profile === "mica_rts") {
      rules.exports = {
        profile: profile as PackExportProfile,
        regulatorJson:
          typeof e.regulatorJson === "string" ? e.regulatorJson : undefined,
      };
      if (!rules.exports.regulatorJson) delete rules.exports.regulatorJson;
    }
  }

  return Object.keys(rules).length ? rules : undefined;
}

function mergePackRules(
  base: PackRules | undefined,
  over: PackRules | undefined,
): PackRules | undefined {
  if (!base && !over) return undefined;
  if (!over) return base;
  if (!base) return over;
  return {
    ...base,
    ...over,
    regulator: over.regulator ?? base.regulator,
    referenceRate: over.referenceRate
      ? { ...base.referenceRate, ...over.referenceRate }
      : base.referenceRate,
    economics: over.economics
      ? {
          ...base.economics,
          ...over.economics,
          cashDesk: over.economics.cashDesk ?? base.economics?.cashDesk,
          valuationCcys:
            over.economics.valuationCcys ?? base.economics?.valuationCcys,
        }
      : base.economics,
    travelRule: over.travelRule
      ? { ...base.travelRule, ...over.travelRule }
      : base.travelRule,
    cdd: over.cdd ?? base.cdd,
    retention: over.retention ?? base.retention,
    riskFormIds: over.riskFormIds ?? base.riskFormIds,
    exports: over.exports ?? base.exports,
  };
}

function toMetadata(doc: RawPackDoc): PackMetadata {
  const locale = (LOCALES as readonly string[]).includes(doc.locale)
    ? (doc.locale as Locale)
    : undefined;
  return {
    id: doc.id,
    version: doc.version ?? 1,
    name: doc.name,
    jurisdiction: doc.jurisdiction,
    timezone: doc.timezone,
    quoteCcy: doc.quoteCcy,
    locale,
  };
}

function toResolved(doc: RawPackDoc): PackResolved {
  const rules = parsePackRules(doc.rules);
  return {
    ...toMetadata(doc),
    locale: (LOCALES as readonly string[]).includes(doc.locale)
      ? (doc.locale as Locale)
      : "en",
    timezone: doc.timezone,
    quoteCcy: doc.quoteCcy,
    defaults: doc.defaults ?? {},
    fields: parsePackFields(doc.fields),
    labels: parsePackLabels(doc.labels),
    enums: parsePackEnums(doc.enums),
    exports: {
      xlsx: {
        subjects: asStringArray(doc.exports?.xlsx?.subjects),
        transactions: asStringArray(doc.exports?.xlsx?.transactions),
        wallets: asStringArray(doc.exports?.xlsx?.wallets),
      },
    },
    customFields: parseCustomFields(doc.customFields),
    ...(rules ? { rules } : {}),
  };
}

function validatePackId(id: string): string {
  if (!PACK_ID_RE.test(id))
    throw new EngineError("PACK_INVALID", { detail: `id ${id}` });
  return id;
}

/**
 * The later layer replaces a field rule, except `kinds`: overrides only carry
 * visible/required, and must not turn a person-only field into one for everyone.
 */
function mergeFields(
  base: Record<string, unknown> = {},
  over: Record<string, unknown> = {},
): Record<string, unknown> {
  const out = { ...base, ...over };
  for (const [key, rule] of Object.entries(over)) {
    const kinds = (base[key] as { kinds?: unknown } | null | undefined)?.kinds;
    if (kinds && rule && typeof rule === "object" && !("kinds" in rule))
      out[key] = { ...rule, kinds };
  }
  return out;
}

function deepMergePack(base: RawPackDoc, over: RawPackDoc): RawPackDoc {
  const baseRules = parsePackRules(base.rules);
  const overRules = parsePackRules(over.rules);
  const rules = mergePackRules(baseRules, overRules);
  const merged: RawPackDoc = {
    ...base,
    id: over.id || base.id,
    version: over.version ?? base.version,
    name: over.name || base.name,
    jurisdiction: over.jurisdiction || base.jurisdiction,
    locale: over.locale || base.locale,
    timezone: over.timezone || base.timezone,
    quoteCcy: over.quoteCcy || base.quoteCcy,
    defaults: { ...base.defaults, ...over.defaults },
    fields: mergeFields(base.fields, over.fields),
    labels: { ...base.labels, ...over.labels },
    enums: { ...base.enums, ...over.enums },
    exports: over.exports ?? base.exports,
    customFields: over.customFields ?? base.customFields,
    ...(rules ? { rules } : {}),
  };
  return merged;
}
export { deepMergePack as deepMerge, toResolved };

export async function listShippedPacks(): Promise<PackMetadata[]> {
  const names = embeddedPacks
    ? Object.keys(embeddedPacks)
    : (await fs.readdir(packsDir(), { withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name);
  const ids = names
    .filter(
      (name) =>
        name.endsWith(".yaml") &&
        !name.startsWith("_") &&
        !name.includes(".template"),
    )
    .map((name) => name.slice(0, -".yaml".length))
    .sort();
  const out: PackMetadata[] = [];
  for (const id of ids) {
    try {
      const doc = await readShippedRaw(id);
      out.push(toMetadata(doc));
    } catch {
      // skip unreadable pack files
    }
  }
  return out;
}

async function readShippedRaw(id: string): Promise<RawPackDoc> {
  validatePackId(id);
  const doc = parseYaml(await shippedYaml(id)) as RawPackDoc;
  if (!doc || typeof doc !== "object")
    throw new EngineError("PACK_INVALID", { detail: id });
  if (typeof doc.id !== "string" || doc.id !== id)
    throw new EngineError("PACK_INVALID", {
      detail: `id mismatch ${doc.id} vs ${id}`,
    });
  if (typeof doc.version === "string") doc.version = Number(doc.version);
  if (typeof doc.version !== "number" || !Number.isInteger(doc.version))
    doc.version = 1;
  if (typeof doc.name !== "string" || !doc.name)
    throw new EngineError("PACK_INVALID", { detail: `${id}: name` });
  if (typeof doc.jurisdiction !== "string" || !doc.jurisdiction)
    throw new EngineError("PACK_INVALID", { detail: `${id}: jurisdiction` });
  if (typeof doc.timezone !== "string" || !doc.timezone)
    throw new EngineError("PACK_INVALID", { detail: `${id}: timezone` });
  if (typeof doc.quoteCcy !== "string" || doc.quoteCcy.length !== 3)
    throw new EngineError("PACK_INVALID", { detail: `${id}: quoteCcy` });
  if (!LOCALES.includes(doc.locale as Locale))
    throw new EngineError("PACK_INVALID", { detail: `${id}: locale` });
  return doc;
}

export async function readShippedPack(id: string): Promise<RawPackDoc> {
  if (id === KERNEL_ID) {
    const doc = parseYaml(await shippedYaml(KERNEL_ID)) as RawPackDoc;
    if (typeof doc.version === "string") doc.version = Number(doc.version);
    if (typeof doc.version !== "number" || !Number.isInteger(doc.version))
      doc.version = 1;
    return doc;
  }
  return readShippedRaw(id);
}

const OVERRIDES_SCHEMA = z.object({
  fields: z
    .record(
      z.object({
        visible: z.boolean().optional(),
        required: z.boolean().optional(),
        section: z.string().optional(),
      }),
    )
    .optional()
    .default({}),
  labels: z.record(z.record(z.string())).optional().default({}),
});

export async function readPackOverrides(
  paths: Pick<VaultPaths, "fieldsYaml">,
): Promise<PackOverride> {
  if (!(await exists(paths.fieldsYaml))) return {};
  const parsed = OVERRIDES_SCHEMA.safeParse(
    parseYaml(await fs.readFile(paths.fieldsYaml, "utf8")),
  );
  if (!parsed.success) return {};
  return parsed.data as PackOverride;
}

const WALLET_BUILTIN = new Set([
  "chain",
  "network",
  "address",
  "addressNormalized",
  "addressType",
  "label",
  "status",
  "risk",
  "organization",
  "screening",
  "extras",
]);

const customizationSchema = z.object({
  fields: z
    .record(
      z.object({
        visible: z.boolean(),
        required: z.boolean(),
      }),
    )
    .optional()
    .default({}),
  customFields: z
    .array(
      z.object({
        key: z.string(),
        entity: z.enum(["subject", "tx", "wallet"]),
        type: z.enum(["string", "enum", "boolean", "decimal", "date"]),
        options: z.array(z.string()).optional(),
        label: z.record(z.string()).optional(),
        required: z.boolean().optional(),
        warnIfMissing: z.boolean().optional(),
        kinds: z.array(z.enum(["natural_person", "legal_entity"])).optional(),
      }),
    )
    .optional()
    .default([]),
});

/** Rejects a CUSTOM editor payload with VALIDATION and a precise field path. */
export function assertCustomization(raw: unknown): PackCustomization {
  const parsed = customizationSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new EngineError("VALIDATION", {
      field: issue?.path.join(".") || "pack",
      detail: issue?.message,
    });
  }
  const fields: PackCustomization["fields"] = {};
  for (const [key, rule] of Object.entries(parsed.data.fields)) {
    if (!FIELD_KEY_RE.test(key) || !CUSTOMIZABLE_FIELDS.has(key))
      throw new EngineError("VALIDATION", {
        field: `fields.${key}`,
        detail: "unknown field",
      });
    fields[key] = {
      visible: rule.required ? true : rule.visible,
      required: rule.required,
    };
  }
  const seen = new Set<string>();
  const customFields: PackCustomField[] = [];
  parsed.data.customFields.forEach((cf, i) => {
    const at = `customFields.${i}`;
    if (!CUSTOM_KEY_RE.test(cf.key))
      throw new EngineError("VALIDATION", {
        field: `${at}.key`,
        detail: "key",
      });
    const id = `${cf.entity}:${cf.key}`;
    if (seen.has(id))
      throw new EngineError("VALIDATION", {
        field: `${at}.key`,
        detail: "duplicate",
      });
    seen.add(id);
    const builtins =
      cf.entity === "subject"
        ? SUBJECT_BUILTIN
        : cf.entity === "wallet"
          ? WALLET_BUILTIN
          : TX_BUILTIN;
    if (builtins.has(cf.key))
      throw new EngineError("VALIDATION", {
        field: `${at}.key`,
        detail: "collides with a built-in field",
      });
    const label: PackCustomField["label"] = {};
    for (const l of LOCALES) {
      const v = cf.label?.[l];
      if (typeof v === "string" && v.trim()) label[l] = v.trim();
    }
    if (Object.keys(label).length === 0)
      throw new EngineError("VALIDATION", {
        field: `${at}.label`,
        detail: "label",
      });
    let options: string[] | undefined;
    if (cf.type === "enum") {
      options = (cf.options ?? [])
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (options.length === 0)
        throw new EngineError("VALIDATION", {
          field: `${at}.options`,
          detail: "enum needs options",
        });
    }
    const field: PackCustomField = {
      key: cf.key,
      entity: cf.entity,
      type: cf.type,
      options,
      label,
    };
    if (cf.required === true) field.required = true;
    if (cf.warnIfMissing === true) field.warnIfMissing = true;
    if (Array.isArray(cf.kinds) && cf.kinds.length) field.kinds = [...cf.kinds];
    customFields.push(field);
  });
  return { fields, customFields };
}

export async function readCustomPack(
  paths: Pick<VaultPaths, "customPackYaml">,
): Promise<PackCustomization | null> {
  if (!(await exists(paths.customPackYaml))) return null;
  let parsed: PackCustomization;
  try {
    parsed = assertCustomization(
      parseYaml(await fs.readFile(paths.customPackYaml, "utf8")),
    );
  } catch (err) {
    if (err instanceof EngineError && err.code === "VALIDATION")
      throw new EngineError("PACK_INVALID", {
        detail: err.detail ?? "config/custom-pack.yaml",
      });
    throw err;
  }
  return parsed;
}

export async function writeCustomPack(
  paths: Pick<VaultPaths, "customPackYaml">,
  customization: PackCustomization,
): Promise<void> {
  const cleaned = assertCustomization(customization);
  await fs.writeFile(
    paths.customPackYaml,
    stringifyYaml({
      fields: cleaned.fields,
      customFields: cleaned.customFields,
    }),
    "utf8",
  );
}

function customizationToDoc(
  customization: PackCustomization,
  shipped: RawPackDoc,
): RawPackDoc {
  const shippedFields = (shipped.fields ?? {}) as Record<
    string,
    { section?: unknown }
  >;
  const fields: Record<string, unknown> = {};
  for (const [key, rule] of Object.entries(customization.fields)) {
    const section = shippedFields[key]?.section;
    fields[key] = {
      visible: rule.visible,
      required: rule.required,
      section: typeof section === "string" ? section : "other",
    };
  }
  return {
    id: "",
    name: "",
    jurisdiction: "",
    locale: "",
    timezone: "",
    quoteCcy: "",
    fields,
    customFields: customization.customFields,
  };
}

/** kernel, then the shipped pack, then CUSTOM's vault file, then fields.yaml. */
export async function composeActivePack(
  paths: Pick<VaultPaths, "fieldsYaml" | "customPackYaml">,
  id: string,
): Promise<RawPackDoc> {
  const kernel = await readShippedRaw(KERNEL_ID);
  const shipped = await readShippedRaw(id);
  let doc = deepMergePack(kernel, shipped);
  if (id === CUSTOM_ID) {
    const custom = await readCustomPack(paths);
    if (custom) doc = deepMergePack(doc, customizationToDoc(custom, shipped));
  }
  return deepMergePack(
    doc,
    packDocFromOverrides(await readPackOverrides(paths)),
  );
}

export async function writePackOverrides(
  paths: Pick<VaultPaths, "fieldsYaml">,
  overrides: PackOverride,
): Promise<void> {
  const cleaned = OVERRIDES_SCHEMA.parse(overrides ?? {});
  if (
    Object.keys(cleaned.fields).length === 0 &&
    Object.keys(cleaned.labels).length === 0
  ) {
    await fs.rm(paths.fieldsYaml, { force: true });
    return;
  }
  await fs.writeFile(paths.fieldsYaml, stringifyYaml(cleaned), "utf8");
}

async function readSnapshot(
  paths: Pick<VaultPaths, "packYaml">,
): Promise<RawPackDoc | null> {
  if (!(await exists(paths.packYaml))) return null;
  const doc = parseYaml(
    await fs.readFile(paths.packYaml, "utf8"),
  ) as RawPackDoc;
  if (!doc || typeof doc !== "object" || typeof doc.id !== "string")
    return null;
  return doc;
}

export async function resolveInitialPack(
  packId: string,
  locale: Locale,
): Promise<RawPackDoc> {
  const shipped = await readShippedPack(packId);
  const merged = deepMergePack(await readShippedRaw(KERNEL_ID), shipped);
  if (!merged.locale) merged.locale = locale;
  return merged;
}

export async function resolvePack(
  paths: Pick<VaultPaths, "packYaml" | "fieldsYaml" | "customPackYaml">,
  configPack: { id: string; version: number; overridesPath: string },
  overrides: PackOverride,
  locale: Locale,
): Promise<PackResolved> {
  const snapshot = await readSnapshot(paths);
  const activeId = snapshot?.id ?? configPack.id;
  if (activeId === CUSTOM_ID)
    return toResolved(await composeActivePack(paths, CUSTOM_ID));
  if (snapshot) {
    const base = await readShippedRaw(snapshot.id).catch(() => null);
    // The kernel comes first so snapshots written before `kinds` get them too.
    const mergedDoc = base
      ? deepMergePack(
          deepMergePack(await readShippedRaw(KERNEL_ID), base),
          snapshot,
        )
      : snapshot;
    return toResolved(
      deepMergePack(mergedDoc, packDocFromOverrides(overrides)),
    );
  }
  const id = configPack.id;
  const shipped = await readShippedRaw(id).catch(() => {
    throw new EngineError("PACK_NOT_FOUND", { detail: id });
  });
  const merged = deepMergePack(await readShippedRaw(KERNEL_ID), shipped);
  return toResolved(merged);
}

function packDocFromOverrides(overrides: PackOverride): RawPackDoc {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(overrides.fields ?? {}))
    fields[key] = value;
  const labels: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(overrides.labels ?? {}))
    labels[key] = value;
  return {
    id: "",
    name: "",
    jurisdiction: "",
    locale: "",
    timezone: "",
    quoteCcy: "",
    fields,
    labels,
  };
}
export { packDocFromOverrides as overrideToDoc };

export async function writePackSnapshot(
  paths: Pick<VaultPaths, "packYaml">,
  pack: PackResolved,
): Promise<void> {
  const doc: RawPackDoc = {
    id: pack.id,
    version: pack.version,
    name: pack.name,
    jurisdiction: pack.jurisdiction,
    locale: pack.locale,
    timezone: pack.timezone,
    quoteCcy: pack.quoteCcy,
    defaults: pack.defaults,
    fields: pack.fields,
    labels: pack.labels,
    enums: pack.enums,
    exports: { xlsx: pack.exports.xlsx },
    customFields: pack.customFields as unknown as Record<string, unknown>[],
    ...(pack.rules ? { rules: pack.rules } : {}),
  };
  await fs.writeFile(paths.packYaml, stringifyYaml(doc), "utf8");
}
