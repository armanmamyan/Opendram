/** Unknown/extras keys the UI surfaces under "Other fields" — history is never rewritten. */
export function otherFields(
  meta: Record<string, unknown>,
  known: Set<string>,
): [string, string][] {
  const out: [string, string][] = [];
  const extras = meta.extras as Record<string, unknown> | undefined;
  if (extras)
    for (const [k, v] of Object.entries(extras))
      out.push([`extras.${k}`, v === null || v === undefined ? "" : String(v)]);
  for (const [k, v] of Object.entries(meta)) {
    if (known.has(k) || v === null || v === undefined || v === "") continue;
    if (typeof v === "object") continue;
    out.push([k, String(v)]);
  }
  return out;
}
