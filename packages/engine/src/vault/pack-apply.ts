import { EngineError } from "../protocol/errors.ts";
import type { PackResolved } from "../schema/pack.ts";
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
    const value = fields[field];
    const empty =
      value === undefined ||
      value === null ||
      value === "" ||
      (Array.isArray(value) && value.length === 0);
    if (empty)
      throw new EngineError("REQUIRED", {
        field,
        detail: `${pack.id}: ${key} is required by pack`,
      });
  }
}

function sameExtra(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function validateExtras(
  vault: Vault,
  entity: "subject" | "tx",
  extras: unknown,
  previous?: unknown,
): void {
  if (extras === undefined || extras === null) return;
  if (typeof extras !== "object" || Array.isArray(extras))
    throw new EngineError("VALIDATION", { field: "extras" });
  const pack = vault.state.pack;
  const custom = (pack.customFields ?? []).filter((f) => f.entity === entity);
  const known = new Set(custom.map((f) => f.key));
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
