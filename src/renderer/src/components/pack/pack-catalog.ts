import type {
  Locale,
  PackCustomField,
  PackResolved,
  PackSubjectKind,
} from "@apollo/engine/schema";
import type { MessageKey } from "../../i18n";

export interface CatalogField {
  key: string;
  labelKey: MessageKey;
  entity: "subject" | "tx" | "wallet";
}

/** Built-in fields the CUSTOM editor can show or require. Core identity fields stay locked. */
export const BUILTIN_FIELDS: CatalogField[] = [
  {
    key: "subject.patronymic",
    labelKey: "subjects.form.patronymic",
    entity: "subject",
  },
  { key: "subject.dob", labelKey: "subjects.form.dob", entity: "subject" },
  {
    key: "subject.nationality",
    labelKey: "subjects.form.nationality",
    entity: "subject",
  },
  {
    key: "subject.residency",
    labelKey: "subjects.form.residency",
    entity: "subject",
  },
  {
    key: "subject.docType",
    labelKey: "subjects.form.docType",
    entity: "subject",
  },
  {
    key: "subject.docNumber",
    labelKey: "subjects.form.docNumber",
    entity: "subject",
  },
  {
    key: "subject.docCountry",
    labelKey: "subjects.form.docCountry",
    entity: "subject",
  },
  {
    key: "subject.docExpires",
    labelKey: "subjects.form.docExpires",
    entity: "subject",
  },
  { key: "subject.email", labelKey: "subjects.form.email", entity: "subject" },
  { key: "subject.phone", labelKey: "subjects.form.phone", entity: "subject" },
  {
    key: "subject.address",
    labelKey: "subjects.form.address",
    entity: "subject",
  },
  { key: "subject.taxId", labelKey: "subjects.form.taxId", entity: "subject" },
  {
    key: "subject.legalName",
    labelKey: "subjects.form.legalName",
    entity: "subject",
  },
  {
    key: "subject.registrationNumber",
    labelKey: "subjects.form.registrationNumber",
    entity: "subject",
  },
  { key: "tx.settlement", labelKey: "tx.form.settlement", entity: "tx" },
  { key: "tx.venue", labelKey: "tx.form.venue", entity: "tx" },
  { key: "tx.notionalQuote", labelKey: "tx.form.notional", entity: "tx" },
  { key: "tx.txRef", labelKey: "tx.form.txRef", entity: "tx" },
  { key: "tx.fee", labelKey: "tx.form.fee", entity: "tx" },
  { key: "tx.note", labelKey: "tx.form.note", entity: "tx" },
];

export const LOCKED_FIELDS: {
  labelKey: MessageKey;
  entity: "subject" | "tx" | "wallet";
}[] = [
  { labelKey: "subjects.form.displayName", entity: "subject" },
  { labelKey: "subjects.form.kind", entity: "subject" },
  { labelKey: "tx.form.direction", entity: "tx" },
  { labelKey: "tx.form.asset", entity: "tx" },
  { labelKey: "tx.form.qty", entity: "tx" },
  { labelKey: "tx.form.bookedAt", entity: "tx" },
];

export type FieldRule = { visible: boolean; required: boolean };

export function rulesFromPack(pack: PackResolved): Record<string, FieldRule> {
  const out: Record<string, FieldRule> = {};
  for (const field of BUILTIN_FIELDS) {
    const required = pack.fields[field.key]?.required ?? false;
    out[field.key] = {
      visible: required || (pack.fields[field.key]?.visible ?? true),
      required,
    };
  }
  return out;
}

export interface CustomFieldDraft {
  id: string;
  key: string;
  keyTouched: boolean;
  entity: "subject" | "tx" | "wallet";
  type: PackCustomField["type"];
  options: string;
  labelHy: string;
  labelRu: string;
  labelEn: string;
  /** Not editable here; carried through so a save does not drop them. */
  required?: boolean;
  warnIfMissing?: boolean;
  kinds?: PackSubjectKind[];
}

export function draftFromField(field: PackCustomField): CustomFieldDraft {
  return {
    id: crypto.randomUUID(),
    key: field.key,
    keyTouched: true,
    entity: field.entity,
    type: field.type,
    options: (field.options ?? []).join("\n"),
    labelHy: field.label.hy ?? "",
    labelRu: field.label.ru ?? "",
    labelEn: field.label.en ?? "",
    required: field.required,
    warnIfMissing: field.warnIfMissing,
    kinds: field.kinds,
  };
}

export function blankDraft(): CustomFieldDraft {
  return {
    id: crypto.randomUUID(),
    key: "",
    keyTouched: false,
    entity: "subject",
    type: "string",
    options: "",
    labelHy: "",
    labelRu: "",
    labelEn: "",
  };
}

/** "Licence type" → licenceType. Empty when the label has no latin letters. */
export function keyFromLabel(label: string): string {
  const parts = label
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  const camel = parts
    .map((part, index) => {
      const lower = part.toLowerCase();
      return index === 0
        ? lower
        : lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join("");
  return /^[a-z]/.test(camel) ? camel : "";
}

export function draftToField(draft: CustomFieldDraft): PackCustomField {
  const label: PackCustomField["label"] = {};
  if (draft.labelHy.trim()) label.hy = draft.labelHy.trim();
  if (draft.labelRu.trim()) label.ru = draft.labelRu.trim();
  if (draft.labelEn.trim()) label.en = draft.labelEn.trim();
  const options =
    draft.type === "enum"
      ? draft.options
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.length > 0)
      : undefined;
  return {
    key: draft.key.trim(),
    entity: draft.entity,
    type: draft.type,
    options,
    label,
    ...(draft.required ? { required: true } : {}),
    ...(draft.warnIfMissing ? { warnIfMissing: true } : {}),
    ...(draft.entity === "subject" && draft.kinds?.length
      ? { kinds: draft.kinds }
      : {}),
  };
}

/** The "applies to" select's value as an entity. */
export function entityFromValue(value: string): PackCustomField["entity"] {
  return value === "tx" || value === "wallet" ? value : "subject";
}

export function customFieldLabel(
  field: PackCustomField,
  locale: Locale,
): string {
  return (
    field.label[locale] ??
    field.label.en ??
    field.label.hy ??
    field.label.ru ??
    field.key
  );
}

/** `kinds` limits a subject field to people or companies; elsewhere ignored. */
function customFieldApplies(field: PackCustomField, kind?: string): boolean {
  if (field.entity !== "subject" || !field.kinds?.length || !kind) return true;
  return (field.kinds as string[]).includes(kind);
}

export function customFieldRequired(
  field: PackCustomField,
  kind?: string,
): boolean {
  return Boolean(field.required) && customFieldApplies(field, kind);
}

/**
 * The custom fields a form shows. One meant for the other subject kind stays
 * hidden unless the record already holds a value for it.
 */
export function shownCustomFields(
  fields: readonly PackCustomField[] | undefined,
  entity: PackCustomField["entity"],
  opts: { kind?: string; stored?: Record<string, unknown> } = {},
): PackCustomField[] {
  return (fields ?? []).filter((field) => {
    if (field.entity !== entity) return false;
    if (customFieldApplies(field, opts.kind)) return true;
    const value = opts.stored?.[field.key];
    return value !== undefined && value !== null && value !== "";
  });
}

/** Overlay edited custom fields onto stored extras, leaving removed keys unchanged. */
export function applyCustomExtras(
  stored: Record<string, unknown> | undefined,
  edited: Record<string, unknown>,
  fields: PackCustomField[],
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(stored ?? {}) };
  for (const field of fields) {
    const value = edited[field.key];
    const blank =
      field.type === "boolean"
        ? value !== true && value !== false
        : value === undefined || value === null || value === "";
    if (blank) delete next[field.key];
    else next[field.key] = value;
  }
  return next;
}
