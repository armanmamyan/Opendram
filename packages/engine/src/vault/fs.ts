import { promises as fs } from "node:fs";
import path from "node:path";

// Only the Edge Function bundle works exclusively in private, per-request
// directories. PostgreSQL locks and commits the persistent workspace records.
declare const __OPENDRAM_EPHEMERAL__: boolean;
export const ephemeralVault =
  typeof __OPENDRAM_EPHEMERAL__ !== "undefined" && __OPENDRAM_EPHEMERAL__;

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDir(p: string): Promise<void> {
  await fs.mkdir(p, { recursive: true });
}

/** Write via temp file + rename so a crash never leaves a half-written file. */
export async function writeAtomic(
  file: string,
  contents: string | Uint8Array,
): Promise<void> {
  await ensureDir(path.dirname(file));
  if (ephemeralVault) return fs.writeFile(file, contents);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, contents);
  await fs.rename(tmp, file);
}

export async function appendLine(file: string, line: string): Promise<void> {
  await ensureDir(path.dirname(file));
  // Deno's appendFile applies a default mode with Deno.chmod, which the
  // Supabase Edge runtime blocks. A request's private copy has no other writer.
  if (ephemeralVault) {
    const current = (await readTextOrNull(file)) ?? "";
    return fs.writeFile(file, `${current}${line}\n`, "utf8");
  }
  await fs.appendFile(file, `${line}\n`, "utf8");
}

export async function readText(file: string): Promise<string> {
  return fs.readFile(file, "utf8");
}

export async function readTextOrNull(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function listFiles(dir: string, ext: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isFile() && e.name.endsWith(ext))
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function listDirs(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return entries
      .filter((e) => e.isDirectory())
      .map((e) => path.join(dir, e.name))
      .sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function removeIfExists(p: string): Promise<void> {
  await fs.rm(p, { recursive: true, force: true });
}

export { fs };
