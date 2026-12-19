import { app, safeStorage } from "electron";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  validSetupDraft,
  type WorkspaceSetupDraft,
} from "../../shared/workspace.ts";
import { secureStorageAvailable } from "./session.ts";

/** Drafts older than this are dropped: the project has likely moved on. */
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;

const file = () => path.join(app.getPath("userData"), "workspace-setup.bin");

/**
 * The unfinished workspace setup, encrypted with the OS keychain like saved
 * sessions (the activation link is a credential). Without OS encryption no
 * draft is kept and setup simply starts over.
 */
export function loadSetupDraft(): WorkspaceSetupDraft | null {
  if (!secureStorageAvailable()) return null;
  try {
    const draft: unknown = JSON.parse(
      safeStorage.decryptString(readFileSync(file())),
    );
    if (!validSetupDraft(draft) || Date.now() - draft.savedAt > MAX_AGE)
      return null;
    return draft;
  } catch {
    return null;
  }
}

export function saveSetupDraft(draft: WorkspaceSetupDraft | null): void {
  if (!draft) {
    rmSync(file(), { force: true });
    return;
  }
  if (!secureStorageAvailable() || !validSetupDraft(draft)) return;
  const target = file();
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(
    `${target}.tmp`,
    safeStorage.encryptString(JSON.stringify(draft)),
    { mode: 0o600 },
  );
  renameSync(`${target}.tmp`, target);
}
