import type { Locale } from "./enums.ts";

export type PackLabels = Record<string, Partial<Record<Locale, string>>>;
export type PackEntity = "subject" | "tx" | "wallet" | "case";
export interface PackField {
  visible: boolean;
  required: boolean;
  section: string;
}
export interface PackCustomField {
  key: string;
  entity: "subject" | "tx" | "wallet";
  type: "string" | "enum" | "boolean" | "decimal" | "date";
  options?: string[];
  label: Partial<Record<Locale, string>>;
  /** Hard-required on write (extras.<key>). */
  required?: boolean;
  /** Soft warning when missing; does not block the write. */
  warnIfMissing?: boolean;
  /**
   * When set, required / warnIfMissing only apply for these subject kinds.
   * Ignored for tx and wallet custom fields.
   */
  kinds?: Array<"natural_person" | "legal_entity">;
}

export type PackExportProfile = "cba" | "generic" | "mica_rts";
export type PackTravelRuleEnforcement = "warn" | "block";

/** Jurisdiction-specific behaviour declared in pack YAML (optional). */
export interface PackRules {
  regulator?: { code: string; name: string };
  referenceRate?: {
    quoteCcy: string;
    source: string;
    requiredForQuoteCcys?: string[];
    optional?: boolean;
    label?: Partial<Record<Locale, string>>;
  };
  economics?: {
    vatRateBpsDefault?: number;
    cashDesk?: { ccy: string; capMinor: number; decimals?: number };
    valuationCcys?: string[];
  };
  travelRule?: {
    enabled: boolean;
    enforcement: PackTravelRuleEnforcement;
    fields?: string[];
    selfHostedCheckThreshold?: { amount: number; ccy: string };
  };
  cdd?: {
    occasionalTxThresholds?: Array<{
      amount: number;
      ccy: string;
      label?: string;
    }>;
  };
  retention?: { years: number; extendableToYears?: number };
  riskFormIds?: string[];
  exports?: { profile: PackExportProfile; regulatorJson?: string };
}

export interface PackMetadata {
  id: string;
  version: number;
  name: string;
  jurisdiction: string;
  /** Present on shipped-pack listings so the UI can set defaults. */
  timezone?: string;
  quoteCcy?: string;
  locale?: Locale;
}
export interface PackDefaults {
  timezoneDefault?: string;
  localeDefault?: Locale;
  quoteCcyDefault?: string;
  [key: string]: unknown;
}
export interface PackResolved extends PackMetadata {
  locale: Locale;
  timezone: string;
  quoteCcy: string;
  defaults: PackDefaults;
  fields: Record<string, PackField>;
  labels: PackLabels;
  enums: Record<string, string[]>;
  exports: {
    xlsx: { subjects: string[]; transactions: string[]; wallets: string[] };
  };
  customFields: PackCustomField[];
  warnings?: {
    entity: PackEntity;
    id: string;
    field: string;
    message: string;
  }[];
  rules?: PackRules;
}
export interface PackOverride {
  fields?: Record<string, Partial<PackField>>;
  labels?: PackLabels;
}

/** Show/required rules and extra fields edited in the app for the CUSTOM pack. */
export interface PackCustomization {
  fields: Record<string, { visible: boolean; required: boolean }>;
  customFields: PackCustomField[];
}

/** Soft warning collected at write time (does not block). */
export interface PackWriteWarning {
  entity: PackEntity;
  field: string;
  id: string;
  message: string;
}

export function packLabel(
  pack: PackResolved,
  key: string,
  locale: string,
): string {
  const labels = pack.labels[key];
  return (
    labels?.[locale as Locale] ?? labels?.en ?? labels?.hy ?? labels?.ru ?? key
  );
}

/** VAT default from pack economics rules (0 when unset). */
export function packVatRateBpsDefault(pack: { rules?: PackRules }): number {
  return pack.rules?.economics?.vatRateBpsDefault ?? 0;
}

/** Export profile; packs without rules default to generic. */
export function packExportProfile(pack: {
  rules?: PackRules;
}): PackExportProfile {
  return pack.rules?.exports?.profile ?? "generic";
}

/** JSON filename for regulator / ledger dump. */
export function packRegulatorJsonName(pack: { rules?: PackRules }): string {
  return (
    pack.rules?.exports?.regulatorJson ??
    (packExportProfile(pack) === "cba"
      ? "cba-export.json"
      : "ledger-export.json")
  );
}

/** Quote currency for daily reference rates. */
export function packReferenceQuoteCcy(pack: {
  quoteCcy: string;
  rules?: PackRules;
}): string {
  return (
    pack.rules?.referenceRate?.quoteCcy?.toUpperCase() ??
    pack.quoteCcy.toUpperCase()
  );
}

/** Rate source written on new rate rows. */
export function packReferenceRateSource(pack: { rules?: PackRules }): string {
  return pack.rules?.referenceRate?.source ?? "manual";
}

/** Quote currencies that require a daily reference rate on buy/sell. */
export function packRateRequiredQuoteCcys(pack: {
  quoteCcy: string;
  rules?: PackRules;
}): string[] {
  const ref = pack.rules?.referenceRate;
  if (ref?.optional) return [];
  if (ref?.requiredForQuoteCcys?.length)
    return ref.requiredForQuoteCcys.map((c) => c.toUpperCase());
  if (ref?.quoteCcy) return [ref.quoteCcy.toUpperCase()];
  return [];
}

/** Deal valuation currencies offered for this pack. */
export function packValuationCcys(pack: {
  quoteCcy: string;
  rules?: PackRules;
}): string[] {
  const fromRules = pack.rules?.economics?.valuationCcys;
  if (fromRules?.length) return fromRules.map((c) => c.toUpperCase());
  const quote = pack.quoteCcy.toUpperCase();
  return quote === "USD" ? ["USD"] : [quote, "USD"];
}
