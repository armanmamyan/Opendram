import { EngineError } from "../protocol/errors.ts";
import type {
  PackCustomField,
  PackEntity,
  PackWriteWarning,
} from "../schema/pack.ts";
import type { Vault } from "./vault.ts";

export function packDefaults(
  vault: Vault,
  entity: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const pack = vault.state.pack;
  for (const [key, value] of Object.entries(pack.defaults ?? {})) {
    if (key === `${entity}.*`) out[key.slice(entity.length + 2)] = value;
    else if (key.startsWith(`${entity}.`))
      out[key.slice(entity.length + 1)] = value;
  }
  return out;
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

/** Built-in subject fields that packs may mark required only for legal entities. */
const LEGAL_ENTITY_ONLY_FIELDS = new Set(["legalName", "registrationNumber"]);

export function checkRequired(
  vault: Vault,
  entity: string,
  fields: Record<string, unknown>,
): void {
  const pack = vault.state.pack;
  for (const [key, rule] of Object.entries(pack.fields ?? {})) {
    if (!rule || typeof rule !== "object") continue;
    if (!rule.required) continue;
    if (!key.startsWith(`${entity}.`)) continue;
    const field = key.slice(entity.length + 1);
    if (
      entity === "subject" &&
      LEGAL_ENTITY_ONLY_FIELDS.has(field) &&
      fields.kind !== "legal_entity"
    )
      continue;
    if (isEmpty(fields[field]))
      throw new EngineError("REQUIRED", {
        field,
        detail: `${pack.id}: ${key} is required by pack`,
      });
  }

  const extras =
    fields.extras &&
    typeof fields.extras === "object" &&
    !Array.isArray(fields.extras)
      ? (fields.extras as Record<string, unknown>)
      : {};
  for (const cf of pack.customFields ?? []) {
    if (cf.entity !== entity) continue;
    if (!cf.required) continue;
    if (isEmpty(extras[cf.key]))
      throw new EngineError("REQUIRED", {
        field: `extras.${cf.key}`,
        detail: `${pack.id}: extras.${cf.key} is required by pack`,
      });
  }

  const travel = pack.rules?.travelRule;
  if (
    travel?.enabled &&
    travel.enforcement === "block" &&
    entity === "tx" &&
    travel.fields?.length
  ) {
    for (const key of travel.fields) {
      if (isEmpty(extras[key]))
        throw new EngineError("REQUIRED", {
          field: `extras.${key}`,
          detail: `${pack.id}: travel rule field extras.${key} is required`,
        });
    }
  }
}

function sameExtra(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function customFor(
  vault: Vault,
  entity: "subject" | "tx" | "wallet",
): PackCustomField[] {
  return (vault.state.pack.customFields ?? []).filter(
    (f) => f.entity === entity,
  );
}

/**
 * Soft warnings for missing optional pack custom fields and travel-rule
 * fields when enforcement is "warn". Never blocks the write.
 */
export function collectPackWarnings(
  vault: Vault,
  entity: "subject" | "tx" | "wallet",
  fields: Record<string, unknown>,
): PackWriteWarning[] {
  const pack = vault.state.pack;
  const out: PackWriteWarning[] = [];
  const extras =
    fields.extras &&
    typeof fields.extras === "object" &&
    !Array.isArray(fields.extras)
      ? (fields.extras as Record<string, unknown>)
      : {};

  for (const cf of customFor(vault, entity)) {
    if (!cf.warnIfMissing || cf.required) continue;
    if (!isEmpty(extras[cf.key])) continue;
    out.push({
      entity: entity as PackEntity,
      field: `extras.${cf.key}`,
      id: `warnIfMissing:${cf.key}`,
      message: `${pack.id}: extras.${cf.key} is recommended by pack`,
    });
  }

  const travel = pack.rules?.travelRule;
  if (
    travel?.enabled &&
    travel.enforcement === "warn" &&
    entity === "tx" &&
    travel.fields?.length
  ) {
    for (const key of travel.fields) {
      if (!isEmpty(extras[key])) continue;
      out.push({
        entity: "tx",
        field: `extras.${key}`,
        id: `travelRule:${key}`,
        message: `${pack.id}: travel rule field extras.${key} is recommended`,
      });
    }
  }

  for (const w of pack.warnings ?? []) {
    if (w.entity !== entity) continue;
    const value = w.field.startsWith("extras.")
      ? extras[w.field.slice("extras.".length)]
      : fields[w.field];
    if (!isEmpty(value)) continue;
    out.push({
      entity: w.entity,
      field: w.field,
      id: w.id,
      message: w.message,
    });
  }

  if (entity === "tx") {
    const thresholds = pack.rules?.cdd?.occasionalTxThresholds;
    if (thresholds?.length) {
      const quote = String(fields.quoteCcy ?? "")
        .trim()
        .toUpperCase();
      const notional = txNotionalMajor(fields);
      if (quote && notional !== null) {
        for (const th of thresholds) {
          if (th.ccy.toUpperCase() !== quote) continue;
          if (notional < th.amount) continue;
          out.push({
            entity: "tx",
            field: "notionalQuote",
            id: `occasionalTx:${th.ccy.toUpperCase()}`,
            message:
              th.label ??
              `${pack.id}: occasional VA transaction at or above ${th.amount} ${th.ccy} — complete CDD`,
          });
        }
      }
    }
  }

  return out;
}

/** Best-effort major-unit notional for CDD threshold comparisons. */
function txNotionalMajor(fields: Record<string, unknown>): number | null {
  const direct = fields.notionalQuote;
  if (typeof direct === "string" && direct.trim() !== "") {
    const n = Number(direct);
    if (Number.isFinite(n)) return n;
  }
  if (typeof direct === "number" && Number.isFinite(direct)) return direct;
  const qty = Number(fields.qty);
  const price = Number(fields.price);
  if (Number.isFinite(qty) && Number.isFinite(price)) return qty * price;
  return null;
}

export function validateExtras(
  vault: Vault,
  entity: "subject" | "tx" | "wallet",
  extras: unknown,
  previous?: unknown,
): void {
  if (extras === undefined || extras === null) return;
  if (typeof extras !== "object" || Array.isArray(extras))
    throw new EngineError("VALIDATION", { field: "extras" });
  const pack = vault.state.pack;
  const custom = customFor(vault, entity);
  const known = new Set(custom.map((f) => f.key));
  // Travel-rule field keys are also allowed on txs even when not listed as customFields.
  const travel = pack.rules?.travelRule;
  if (travel?.enabled && entity === "tx") {
    for (const key of travel.fields ?? []) known.add(key);
  }
  const prev =
    previous && typeof previous === "object" && !Array.isArray(previous)
      ? (previous as Record<string, unknown>)
      : {};
  const record = extras as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (known.has(key)) continue;
    // A field removed from the pack must not block edits that leave its old value alone.
    if (
      Object.prototype.hasOwnProperty.call(prev, key) &&
      sameExtra(prev[key], record[key])
    )
      continue;
    throw new EngineError("VALIDATION", {
      field: `extras.${key}`,
      detail: `not a customField in pack ${pack.id}`,
    });
  }
  for (const cf of custom) {
    const value = (extras as Record<string, unknown>)[cf.key];
    if (value === undefined || value === null) continue;
    switch (cf.type) {
      case "string":
        if (typeof value !== "string")
          throw new EngineError("VALIDATION", { field: `extras.${cf.key}` });
        break;
      case "decimal": {
        const ok =
          typeof value === "string" &&
          /^\d+(\.\d+)?$/.test(value) &&
          Number.isFinite(Number(value));
        if (!ok)
          throw new EngineError("VALIDATION", { field: `extras.${cf.key}` });
        break;
      }
      case "boolean":
        if (typeof value !== "boolean")
          throw new EngineError("VALIDATION", { field: `extras.${cf.key}` });
        break;
      case "date":
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
          throw new EngineError("VALIDATION", { field: `extras.${cf.key}` });
        break;
      case "enum":
        if (typeof value !== "string" || !cf.options?.includes(value))
          throw new EngineError("VALIDATION", { field: `extras.${cf.key}` });
        break;
    }
  }
}
