import { app, safeStorage } from "electron";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { rememberAccount } from "./store.ts";

/**
 * Persisted session for the signed-in user. Encrypted with the OS keychain
 * (Keychain on macOS, DPAPI on Windows, libsecret on Linux) via Electron
 * safeStorage. Lives in userData, never in the vault folder, and never
 * crosses to the renderer. Like secrets.ts there is no plaintext fallback:
 * without OS encryption the session lives in memory for this run only.
 */
export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  /** ms since epoch */
  accessExpiresAt: number;
  /** ms since epoch, rolling 30d */
  refreshExpiresAt: number;
  user: { id: string; email: string | null };
  tenant: { id: string; displayName: string };
  devMode: boolean;
}

const FILE = () => path.join(app.getPath("userData"), "auth.bin");

function parse(json: string): StoredSession | null {
  const parsed = JSON.parse(json) as StoredSession;
  if (!parsed?.refreshToken || !parsed.user?.id) return null;
  return parsed;
}

function looksPlaintext(bytes: Buffer): boolean {
  return bytes.subarray(0, 1).toString("utf8") === "{";
}

export function loadSession(): StoredSession | null {
  let bytes: Buffer;
  try {
    bytes = readFileSync(FILE());
  } catch {
    return null;
  }
  if (!safeStorage.isEncryptionAvailable()) {
    // Plaintext tokens from older builds must not stay on disk.
    if (looksPlaintext(bytes)) clearSession();
    return null;
  }
  if (looksPlaintext(bytes)) {
    // A plaintext file from an older build: re-save it encrypted.
    try {
      const legacy = parse(bytes.toString("utf8"));
      if (legacy) saveSession(legacy);
      else clearSession();
      return legacy;
    } catch {
      clearSession();
      return null;
    }
  }
  try {
    return parse(safeStorage.decryptString(bytes));
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  rememberAccount();
  if (!safeStorage.isEncryptionAvailable()) return;
  mkdirSync(path.dirname(FILE()), { recursive: true });
  writeFileSync(FILE(), safeStorage.encryptString(JSON.stringify(session)), {
    mode: 0o600,
  });
}

export function clearSession(): void {
  rmSync(FILE(), { force: true });
}
