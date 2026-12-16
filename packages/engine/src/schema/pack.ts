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
  entity: "subject" | "tx";
  type: "string" | "enum" | "boolean" | "decimal" | "date";
  options?: string[];
  label: Partial<Record<Locale, string>>;
}
export interface PackMetadata {
  id: string;
  version: number;
  name: string;
  jurisdiction: string;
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
