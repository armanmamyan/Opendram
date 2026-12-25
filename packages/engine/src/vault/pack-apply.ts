import Big from "big.js";
import { EngineError } from "../protocol/errors.ts";
import {
  packFieldRequired,
  type PackCustomField,
  type PackEntity,
  type PackSubjectKind,
  type PackWriteWarning,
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

/** Country fields whose "unknown" placeholder is not an answer. */
const COUNTRY_FIELDS = new Set(["residency", "nationality", "docCountry"]);

/** Rows that move no crypto to or from a counterparty: no travel-rule data. */
const NO_TRANSFER_DIRECTIONS = new Set(["fee", "adjustment", "consultancy"]);

function travelRuleApplies(tx: Record<string, unknown>): boolean {
  return (
    tx.kind !== "internal" && !NO_TRANSFER_DIRECTIONS.has(String(tx.direction))
  );
}

function subjectKindOf(fields: Record<string, unknown>): string | undefined {
  return typeof fields.kind === "string" ? fields.kind : undefined;
}

function customApplies(cf: PackCustomField, kind: string | undefined): boolean {
  if (!cf.kinds?.length) return true;
  if (cf.entity !== "subject") return true;
  if (!kind) return true;
  return cf.kinds.includes(kind as PackSubjectKind);
}

export function checkRequired(
  vault: Vault,
  entity: string,
  fields: Record<string, unknown>,
): void {
  const pack = vault.state.pack;
  const kind = entity === "subject" ? subjectKindOf(fields) : undefined;
  for (const key of Object.keys(pack.fields ?? {})) {
    if (!key.startsWith(`${entity}.`)) continue;
    if (!packFieldRequired(pack, key, kind)) continue;
    const field = key.slice(entity.length + 1);
    const unknownCountry =
      entity === "subject" &&
      COUNTRY_FIELDS.has(field) &&
      fields[field] === "unknown" &&
      pack.rules?.rejectUnknownCountry === true;
    if (unknownCountry || isEmpty(fields[field]))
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
    travelRuleApplies(fields) &&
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

  if (entity !== "tx") return out;

  const travel = pack.rules?.travelRule;
  if (travel?.enabled && travelRuleApplies(fields)) {
    if (travel.enforcement === "warn")
      for (const key of travel.fields ?? []) {
        if (!isEmpty(extras[key])) continue;
        push({
          entity: "tx",
          field: `extras.${key}`,
          id: `travelRule:${key}`,
          message: `${pack.id}: travel rule field extras.${key} is recommended`,
        });
      }
    const over = travel.selfHostedCheckThresholds?.find((th) =>
      exceedsThreshold(fields, th),
    );
    if (
      over &&
      extras.selfHostedAddress === true &&
      extras.selfHostedOwnershipAssessed !== true
    )
      push({
        entity: "tx",
        field: "extras.selfHostedOwnershipAssessed",
        id: "travelRule:selfHostedOwnershipAssessed",
        message: `${pack.id}: self-hosted address ownership should be assessed above ${over.amount} ${over.ccy}`,
      });
  }

  for (const th of pack.rules?.cdd?.occasionalTxThresholds ?? []) {
    if (!exceedsThreshold(fields, th)) continue;
    push({
      entity: "tx",
      field: "notionalQuote",
      id: `occasionalTx:${th.ccy.toUpperCase()}`,
      message: `${pack.id}: one-time virtual-asset transaction above ${th.amount} ${th.ccy}: complete customer due diligence${th.label ? ` (${th.label})` : ""}`,
    });
  }

  return out;
}

/**
 * True when the tx notional is strictly above the threshold. False when it is
 * quoted in another currency or the amount cannot be determined.
 */
function exceedsThreshold(
  fields: Record<string, unknown>,
  threshold: { amount: number; ccy: string },
): boolean {
  const quote = String(fields.quoteCcy ?? "").toUpperCase();
  if (quote !== threshold.ccy.toUpperCase()) return false;
  return txNotional(fields)?.gt(threshold.amount) ?? false;
}

/** notionalQuote, or qty × price when it is not set. */
function txNotional(fields: Record<string, unknown>): Big | null {
  const { notionalQuote, qty, price } = fields;
  try {
    if (typeof notionalQuote === "string" && notionalQuote)
      return new Big(notionalQuote);
    if (typeof qty === "string" && typeof price === "string")
      return new Big(qty).times(price);
  } catch {
    // not a decimal string
  }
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
