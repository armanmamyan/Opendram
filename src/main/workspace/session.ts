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

/**
 * A workspace this device remembers. Signing out drops the credentials and
 * keeps the rest, so the next sign-in needs only an email and password.
 */
export interface SavedWorkspace extends WorkspaceConnection {
  name: string;
  /** Set once the first sign-in to the workspace succeeds. */
  email?: string;
  credentials: Credentials | null;
}

export type SignedInWorkspace = SavedWorkspace & { credentials: Credentials };

export function isSignedIn(
  target: SavedWorkspace | undefined,
): target is SignedInWorkspace {
  return Boolean(target?.credentials);
}

function validCredentials(value: Credentials | null | undefined): boolean {
  return (
    value === null ||
    (typeof value?.access_token === "string" &&
      typeof value.refresh_token === "string" &&
      Number.isSafeInteger(value.expires_at))
  );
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

export function secureStorageAvailable(): boolean {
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
            validCredentials(item.credentials) &&
            typeof item.name === "string" &&
            (item.email === undefined || typeof item.email === "string"),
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
