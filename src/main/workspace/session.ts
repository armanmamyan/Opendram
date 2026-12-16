import { app, safeStorage } from "electron";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  connectionKey,
  neonOrigin,
  validProject,
  validPublicKey,
  type WorkspaceConnection,
} from "../../shared/workspace.ts";

export interface Credentials {
  access_token: string;
  refresh_token: string;
  expires_at: number;
}

export interface SavedWorkspace extends WorkspaceConnection {
  name: string;
  credentials: Credentials;
}

function validConnection(item: WorkspaceConnection) {
  try {
    return item.provider === "neon"
      ? Boolean(neonOrigin(item.origin ?? ""))
      : validProject(item.project) && validPublicKey(item.publishableKey);
  } catch {
    return false;
  }
}

function secureStorageAvailable(): boolean {
  return (
    safeStorage.isEncryptionAvailable() &&
    (process.platform !== "linux" ||
      safeStorage.getSelectedStorageBackend() !== "basic_text")
  );
}

export function loadWorkspaces(): Map<string, SavedWorkspace> {
  if (!secureStorageAvailable()) return new Map();
  try {
    const file = path.join(app.getPath("userData"), "workspace-sessions.bin");
    const entries = JSON.parse(
      safeStorage.decryptString(readFileSync(file)),
    ) as SavedWorkspace[];
    return new Map(
      entries
        .filter(
          (item) =>
            item &&
            validConnection(item) &&
            typeof item.credentials?.access_token === "string" &&
            Number.isSafeInteger(item.credentials?.expires_at) &&
            typeof item.credentials?.refresh_token === "string" &&
            typeof item.name === "string",
        )
        .map((item) => [connectionKey(item), item]),
    );
  } catch {
    return new Map();
  }
}

export function saveWorkspaces(entries: Map<string, SavedWorkspace>): void {
  if (!secureStorageAvailable()) return;
  const dir = app.getPath("userData");
  const file = path.join(dir, "workspace-sessions.bin");
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    `${file}.tmp`,
    safeStorage.encryptString(JSON.stringify([...entries.values()])),
    { mode: 0o600 },
  );
  renameSync(`${file}.tmp`, file);
}
