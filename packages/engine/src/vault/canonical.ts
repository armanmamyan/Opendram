import { createHash } from "node:crypto";

/**
 * Deterministic JSON: object keys sorted, arrays kept in order, no
 * whitespace. Used for hashing so the same record produces the same hash on
 * every machine regardless of insertion order.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

export const GENESIS_HASH = `sha256:${"0".repeat(64)}`;

/** Hash of a transaction row: sha256 of canonical JSON minus `hash`. */
export function hashRecord(record: Record<string, unknown>): string {
  const { hash: _omit, ...rest } = record;
  return `sha256:${sha256Hex(canonicalJson(rest))}`;
}
