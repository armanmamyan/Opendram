import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RecentVault } from "../../../shared/host-ops";
import { call, CaspError } from "../lib/casp";
import { useRouter } from "../lib/router";
import { useApp } from "../lib/store";
import { workspaceErrorText } from "../lib/workspace-error";

/**
 * Confirms deleting a local vault. A vault uploaded to a team workspace is
 * uploaded again first; the folder goes to the Trash, never erased outright.
 */
export function DeleteVaultDialog({
  target,
  onOpenChange,
}: {
  target: RecentVault | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const { vault, refreshVault } = useApp();
  const { navigate } = useRouter();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const name = target?.displayName ?? "";
  const workspace = target?.workspace?.name ?? "";
  const isOpen = Boolean(target && vault?.path === target.path);

  async function remove() {
    if (!target) return;
    setBusy(true);
    setFailure("");
    try {
      const { uploadedTo } = await call("host.vault.delete", {
        path: target.path,
      });
      await refreshVault();
      if (isOpen) navigate("/", { replace: true });
      toast.success(
        uploadedTo
          ? t("vault.delete.doneUpload", { name, workspace: uploadedTo })
          : t("vault.delete.done", { name }),
      );
      onOpenChange(false);
    } catch (err) {
      const code = err instanceof CaspError ? err.failure.detail : null;
      setFailure(
        code === "IMPORT_REQUIRES_EMPTY_WORKSPACE" ||
          code === "IMPORT_SOURCE_CHANGED"
          ? t("vault.delete.blocked", { name })
          : code === "SIGN_IN_REQUIRED"
            ? t("vault.delete.signIn", { workspace })
            : workspaceErrorText(err, t),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (busy) return;
        if (!open) setFailure("");
        onOpenChange(open);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("vault.delete.title", { name })}</DialogTitle>
          <DialogDescription>
            {target?.workspace
              ? t("vault.delete.bodyUpload", { workspace })
              : target?.archived
                ? t("vault.delete.bodyArchived")
                : t("vault.delete.body")}
          </DialogDescription>
        </DialogHeader>
        {isOpen && <p className="text-sm">{t("vault.delete.open")}</p>}
        {target && (
          <p className="mono text-muted-foreground text-xs break-all">
            {target.path}
          </p>
        )}
        {failure && (
          <p role="alert" className="text-destructive text-sm">
            {failure}
          </p>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy
              ? t(
                  target?.workspace
                    ? "vault.delete.uploading"
                    : "vault.delete.deleting",
                )
              : t(
                  target?.workspace
                    ? "vault.delete.confirmUpload"
                    : "vault.delete.confirm",
                )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
