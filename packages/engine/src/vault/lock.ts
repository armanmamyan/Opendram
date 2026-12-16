import { promises as fs } from "node:fs";
import { hostname } from "node:os";
import { EngineError } from "../protocol/errors.ts";
import { readTextOrNull } from "./fs.ts";

interface LockInfo {
  pid: number;
  host: string;
  at: string;
}

/**
 * A single `.lock` file with the owning pid. Stale locks (dead pid on the
 * same host, or older than 12h) are taken over so a crash never bricks a
 * vault. This is advisory: it protects two windows of this app, not agents.
 */
export async function acquireLock(
  lockPath: string,
): Promise<() => Promise<void>> {
  const existing = await readTextOrNull(lockPath);
  if (existing) {
    let info: LockInfo | null = null;
    try {
      info = JSON.parse(existing) as LockInfo;
    } catch {
      info = null;
    }
    if (info && !isStale(info)) {
      throw new EngineError("VAULT_LOCKED", {
        detail: `pid ${info.pid} on ${info.host}`,
      });
    }
  }
  const info: LockInfo = {
    pid: process.pid,
    host: hostname(),
    at: new Date().toISOString(),
  };
  await fs.writeFile(lockPath, JSON.stringify(info), "utf8");
  return async () => {
    const current = await readTextOrNull(lockPath);
    if (current === JSON.stringify(info))
      await fs.rm(lockPath, { force: true });
  };
}

function isStale(info: LockInfo): boolean {
  const ageMs = Date.now() - Date.parse(info.at);
  if (Number.isFinite(ageMs) && ageMs > 12 * 3600 * 1000) return true;
  if (info.host !== hostname()) return false;
  try {
    process.kill(info.pid, 0);
    return false;
  } catch {
    return true;
  }
}
