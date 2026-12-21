import Big from "big.js";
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

/** Built-in subject fields that only apply to one kind. */
const PERSON_ONLY_FIELDS = new Set([
  "firstName",
  "lastName",
  "dob",
  "patronymic",
]);
const ENTITY_ONLY_FIELDS = new Set(["legalName", "registrationNumber"]);

function subjectKindOf(fields: Record<string, unknown>): string | undefined {
  return typeof fields.kind === "string" ? fields.kind : undefined;
}

function builtInApplies(field: string, kind: string | undefined): boolean {
  if (!kind) return true;
  if (PERSON_ONLY_FIELDS.has(field)) return kind === "natural_person";
  if (ENTITY_ONLY_FIELDS.has(field)) return kind === "legal_entity";
  return true;
}

function customApplies(cf: PackCustomField, kind: string | undefined): boolean {
  if (!cf.kinds?.length) return true;
  if (cf.entity !== "subject") return true;
  if (!kind) return true;
  return cf.kinds.includes(kind as "natural_person" | "legal_entity");
}

export function checkRequired(
  vault: Vault,
  entity: string,
  fields: Record<string, unknown>,
): void {
  const pack = vault.state.pack;
  const kind = entity === "subject" ? subjectKindOf(fields) : undefined;
  for (const [key, rule] of Object.entries(pack.fields ?? {})) {
    if (!rule || typeof rule !== "object") continue;
    if (!rule.required) continue;
    if (!key.startsWith(`${entity}.`)) continue;
    const field = key.slice(entity.length + 1);
    if (entity === "subject" && !builtInApplies(field, kind)) continue;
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
    if (!customApplies(cf, kind)) continue;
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
  const seen = new Set<string>();
  const kind = entity === "subject" ? subjectKindOf(fields) : undefined;
  const extras =
    fields.extras &&
    typeof fields.extras === "object" &&
    !Array.isArray(fields.extras)
      ? (fields.extras as Record<string, unknown>)
      : {};

  const push = (w: PackWriteWarning) => {
    if (seen.has(w.field)) return;
    seen.add(w.field);
    out.push(w);
  };

  for (const cf of customFor(vault, entity)) {
    if (!cf.warnIfMissing || cf.required) continue;
    if (!customApplies(cf, kind)) continue;
    if (!isEmpty(extras[cf.key])) continue;
    push({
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
      push({
        entity: "tx",
        field: `extras.${key}`,
        id: `travelRule:${key}`,
        message: `${pack.id}: travel rule field extras.${key} is recommended`,
      });
    }
  }

  if (travel?.enabled && entity === "tx" && travel.selfHostedCheckThreshold) {
    const threshold = travel.selfHostedCheckThreshold;
    const selfHosted = extras.selfHostedAddress === true;
    const assessed = extras.selfHostedOwnershipAssessed === true;
    if (
      selfHosted &&
      !assessed &&
      exceedsSelfHostedThreshold(fields, threshold)
    ) {
      push({
        entity: "tx",
        field: "extras.selfHostedOwnershipAssessed",
        id: "travelRule:selfHostedOwnershipAssessed",
        message: `${pack.id}: self-hosted ownership should be assessed above ${threshold.amount} ${threshold.ccy} (TFR Art. 14(5))`,
      });
    }
  }

  for (const w of pack.warnings ?? []) {
    if (w.entity !== entity) continue;
    const value = w.field.startsWith("extras.")
      ? extras[w.field.slice("extras.".length)]
      : fields[w.field];
    if (!isEmpty(value)) continue;
    push({
      entity: w.entity,
      field: w.field,
      id: w.id,
      message: w.message,
    });
  }

  return out;
}

/**
 * Compare the tx notional (or qty × price) against the pack threshold when
 * quote currencies match. Returns false when the amount cannot be determined.
 */
export function exceedsSelfHostedThreshold(
  fields: Record<string, unknown>,
  threshold: { amount: number; ccy: string },
): boolean {
  const quote =
    typeof fields.quoteCcy === "string" ? fields.quoteCcy.toUpperCase() : "";
  if (quote !== threshold.ccy.toUpperCase()) return false;
  let amount: string | null = null;
  if (typeof fields.notionalQuote === "string" && fields.notionalQuote)
    amount = fields.notionalQuote;
  else if (
    typeof fields.qty === "string" &&
    typeof fields.price === "string" &&
    fields.qty &&
    fields.price
  ) {
    try {
      amount = new Big(fields.qty).times(fields.price).toString();
    } catch {
      return false;
    }
  }
  if (!amount) return false;
  try {
    return new Big(amount).gt(threshold.amount);
  } catch {
    return false;
  }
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
    known.add("selfHostedOwnershipAssessed");
    known.add("selfHostedAddress");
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
