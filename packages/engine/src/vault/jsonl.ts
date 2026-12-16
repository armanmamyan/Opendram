import { readTextOrNull, appendLine } from "./fs.ts";

export async function readJsonl<T = unknown>(file: string): Promise<T[]> {
  const text = await readTextOrNull(file);
  if (!text) return [];
  const out: T[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    out.push(JSON.parse(line) as T);
  }
  return out;
}

export async function appendJsonl(
  file: string,
  record: unknown,
): Promise<void> {
  await appendLine(file, JSON.stringify(record));
}

/** Reduce append-only link lines to the newest rev per id, dropping tombstones. */
export function reduceByRev<
  T extends { id: string; rev: number; removed?: boolean },
>(lines: T[]): Map<string, T> {
  const byId = new Map<string, T>();
  for (const line of lines) {
    const prev = byId.get(line.id);
    if (!prev || line.rev >= prev.rev) byId.set(line.id, line);
  }
  for (const [id, row] of byId) if (row.removed) byId.delete(id);
  return byId;
}
