import { GENESIS_HASH, hashRecord } from "./canonical.ts";

/** Seal one row onto a hash chain: `prevHash` is the current head. */
export function sealRow<T extends Record<string, unknown>>(
  unhashed: T,
  head: string,
): T & { prevHash: string; hash: string } {
  const withPrev = { ...unhashed, prevHash: head };
  return { ...withPrev, hash: hashRecord(withPrev) };
}

/** Walk a chain in append order; the first row that does not verify breaks it. */
export function verifyRows(
  rows: readonly { id: string; prevHash: string; hash: string }[],
): { ok: boolean; breakAt: string | null; head: string; length: number } {
  let prev = GENESIS_HASH;
  for (const row of rows) {
    if (
      row.prevHash !== prev ||
      hashRecord(row as unknown as Record<string, unknown>) !== row.hash
    )
      return { ok: false, breakAt: row.id, head: prev, length: rows.length };
    prev = row.hash;
  }
  return { ok: true, breakAt: null, head: prev, length: rows.length };
}
