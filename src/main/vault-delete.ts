import type { RecentVault } from "../shared/host-ops.ts";
import type {
  WorkspaceConnection,
  WorkspaceSessionInfo,
} from "../shared/workspace.ts";
import { WorkspaceError } from "./workspace/http.ts";

/** Everything deleteVault touches, injected so it can be tested without Electron. */
export interface VaultDeleteDeps {
  recents: { list(): RecentVault[]; remove(path: string): unknown };
  /** Real path of the folder, or null when it doesn't exist. */
  resolve(path: string): Promise<string | null>;
  /** True when the folder holds an Open Dram vault (vault.yaml). */
  isVault(path: string): Promise<boolean>;
  /** Path of the local vault the engine has open, if any. */
  openVaultPath(): Promise<string | null>;
  closeOpenVault(): Promise<void>;
  workspace: {
    status(): WorkspaceSessionInfo | null;
    reopen(target: WorkspaceConnection, quiet: boolean): Promise<unknown>;
    close(quiet: boolean): void;
    api<T>(body: unknown): Promise<T>;
  };
  /** Upload the vault folder into the active workspace (idempotent). */
  upload(path: string): Promise<void>;
  /** Move the folder to the OS Trash. */
  trash(path: string): Promise<void>;
  clearLastVault(path: string): void;
}

/**
 * Delete a local vault the app knows about. A vault that was uploaded to a
 * team workspace is uploaded again first: the server finishes a partial
 * upload, confirms an identical one, and refuses one that would overwrite
 * newer team records. Any failure leaves the folder where it is.
 */
export async function deleteVault(
  requested: string,
  deps: VaultDeleteDeps,
): Promise<{ uploadedTo: string | null }> {
  const entry = deps.recents.list().find((item) => item.path === requested);
  if (!entry) throw new WorkspaceError("VAULT_NOT_FOUND", 404);
  const folder = await deps.resolve(requested);
  if (!folder || !(await deps.isVault(folder)))
    throw new WorkspaceError("VAULT_NOT_FOUND", 404);

  let uploadedTo: string | null = null;
  const link = entry.workspace;
  if (link) {
    const target = { ...link, publishableKey: "" };
    const before = deps.workspace.status();
    const switching =
      !before ||
      before.project !== link.project ||
      (before.provider ?? "supabase") !== (link.provider ?? "supabase");
    try {
      // Quietly: the window keeps showing what it showed before.
      if (switching) await deps.workspace.reopen(target, true);
      const profile = await deps.workspace.api<{ role: string }>({
        action: "profile",
      });
      if (profile.role !== "owner")
        throw new WorkspaceError("OWNER_REQUIRED", 403);
      await deps.upload(folder);
      uploadedTo = link.name;
    } finally {
      if (switching) {
        deps.workspace.close(true);
        if (before) await deps.workspace.reopen(before, true).catch(() => {});
      }
    }
  }

  if ((await deps.openVaultPath()) === folder) await deps.closeOpenVault();
  await deps.trash(folder);
  deps.recents.remove(requested);
  deps.clearLastVault(requested);
  return { uploadedTo };
}
