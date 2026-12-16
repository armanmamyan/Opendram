import { app, safeStorage } from "electron";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * Provider keys (Sumsub app token + secret) for BYOK integrations. Encrypted
 * with the OS keychain via Electron safeStorage and stored in userData —
 * never in the vault folder, never in the ledger, never sent to the renderer.
 * Unlike tokens.ts there is no plaintext fallback: without OS encryption we
 * refuse to store API keys at all.
 */
export interface ProviderSecret {
  appToken: string;
  appSecret: string;
  savedAt: string;
}

type SecretMap = Record<string, ProviderSecret>;

const FILE = () => path.join(app.getPath("userData"), "secrets.bin");

export class SecretsUnavailableError extends Error {
  constructor() {
    super("OS keychain encryption is not available");
    this.name = "SecretsUnavailableError";
  }
}

export function secretsAvailable(): boolean {
  return safeStorage.isEncryptionAvailable();
}

function readAll(): SecretMap {
  if (!secretsAvailable()) return {};
  try {
    const json = safeStorage.decryptString(readFileSync(FILE()));
    const parsed = JSON.parse(json) as SecretMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeAll(map: SecretMap): void {
  if (!secretsAvailable()) throw new SecretsUnavailableError();
  mkdirSync(path.dirname(FILE()), { recursive: true });
  writeFileSync(FILE(), safeStorage.encryptString(JSON.stringify(map)), {
    mode: 0o600,
  });
}

export function getSecret(ref: string): ProviderSecret | null {
  return readAll()[ref] ?? null;
}

export function putSecret(
  ref: string,
  secret: Omit<ProviderSecret, "savedAt">,
): void {
  const map = readAll();
  map[ref] = { ...secret, savedAt: new Date().toISOString() };
  writeAll(map);
}

export function removeSecret(ref: string): void {
  const map = readAll();
  if (!(ref in map)) return;
  delete map[ref];
  writeAll(map);
}
