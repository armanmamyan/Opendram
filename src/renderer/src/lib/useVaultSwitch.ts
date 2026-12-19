import { useCallback } from "react";
import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import type { SavedWorkspaceInfo } from "../../../shared/workspace";
import { call, errorText } from "./casp";
import { useRouter } from "./router";
import { useApp } from "./store";
import { needsSignIn, workspaceErrorText } from "./workspace-error";

/**
 * Every way to leave the open vault or workspace for another one. Used by the
 * sidebar switcher, the start screen and the File menu so they behave alike.
 */
export function useVaultSwitch() {
  const { t, locale } = useI18n();
  const { openVault, closeVault, refreshVault, showWorkspace } = useApp();
  const { navigate } = useRouter();

  const openPath = useCallback(
    async (path: string) => {
      try {
        await openVault(path);
        navigate("/", { replace: true });
        return true;
      } catch (err) {
        toast.error(errorText(err, locale));
        return false;
      }
    },
    [openVault, navigate, locale],
  );

  const openFolder = useCallback(async () => {
    const picked = await call("host.pickFolder", {
      mode: "open",
      title: t("dialog.pickOpen"),
      buttonLabel: t("common.open"),
    });
    return picked.path ? openPath(picked.path) : false;
  }, [openPath, t]);

  const openWorkspace = useCallback(
    async (target: SavedWorkspaceInfo) => {
      async function open(): Promise<boolean> {
        try {
          await call("workspace.open", {
            project: target.project,
            provider: target.provider,
            origin: target.origin,
          });
        } catch (err) {
          if (needsSignIn(err)) {
            // An expired session needs no error, only the password again.
            if (err.failure.detail !== "SIGN_IN_REQUIRED")
              toast.error(workspaceErrorText(err, t));
            showWorkspace("signIn", target);
          } else {
            toast.error(workspaceErrorText(err, t), {
              action: { label: t("common.retry"), onClick: () => void open() },
            });
          }
          return false;
        }
        await refreshVault();
        navigate("/", { replace: true });
        return true;
      }
      return open();
    },
    [refreshVault, navigate, showWorkspace, t],
  );

  /** Close what is open (saved workspace sessions stay signed in). */
  const toStart = useCallback(async () => {
    await closeVault();
    navigate("/", { replace: true });
  }, [closeVault, navigate]);

  return { openPath, openFolder, openWorkspace, toStart };
}
