import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { FolderOpen, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RecentVault } from "../../../../shared/host-ops";
import { SectionTitle } from "../../components/bits";
import { DeleteVaultDialog } from "../../components/DeleteVaultDialog";
import { call, isElectron } from "../../lib/casp";
import { useRouter } from "../../lib/router";
import { useApp } from "../../lib/store";
import { useSettingsAccess } from "./settings-pages";

/**
 * Settings → Vault: where the open vault lives and how to leave it. In a team
 * workspace the same page is the workspace: who is connected, and the way out.
 */
export function VaultPage() {
  const { t } = useI18n();
  const { vault, workspace, recents, openVault, closeVault } = useApp();
  const { route, navigate } = useRouter();
  const { showTeam } = useSettingsAccess();
  const [deleting, setDeleting] = useState<RecentVault | null>(null);

  async function pickAnother() {
    const picked = await call("host.pickFolder", {
      mode: "open",
      title: t("dialog.pickOpen"),
      buttonLabel: t("common.open"),
    });
    if (picked.path) {
      await openVault(picked.path);
      navigate("/", { replace: true });
    }
  }
  useEffect(() => {
    if (route.query.get("open") === "1") void pickAnother();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.query]);

  const leave = (
    <>
      <Button size="sm" variant="outline" onClick={() => void pickAnother()}>
        {t("settings.vault.switch")}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          void closeVault().then(() => navigate("/", { replace: true }))
        }
      >
        {t(workspace ? "workspace.close" : "settings.vault.close")}
      </Button>
    </>
  );

  if (workspace)
    return (
      <section id="team" data-tour="team">
        <p className="text-muted-foreground">
          {t("workspace.connected", {
            name: workspace.profile.name,
            role: t(`workspace.role.${workspace.profile.role}`),
          })}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {showTeam ? (
            <Button size="sm" onClick={() => navigate("/team")}>
              <Users aria-hidden />{" "}
              {t(
                workspace.profile.role === "owner"
                  ? "workspace.team"
                  : "workspace.details",
              )}
            </Button>
          ) : null}
          {leave}
        </div>
      </section>
    );

  const archived = recents.some(
    (item) => item.path === vault?.path && item.archived,
  );
  return (
    <>
      <section id="vault">
        <SectionTitle>{t("settings.vault")}</SectionTitle>
        <div className="mono selectable text-xs break-all">
          {vault?.path}
          {archived ? ` · ${t("workspace.archived")}` : ""}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {isElectron && vault ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void call("host.reveal", { path: vault.path })}
            >
              <FolderOpen aria-hidden /> {t("settings.vault.reveal")}
            </Button>
          ) : null}
          {leave}
          {isElectron && vault ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive ml-auto"
              onClick={() =>
                setDeleting(
                  recents.find((item) => item.path === vault.path) ?? {
                    path: vault.path,
                    displayName: vault.displayName,
                    lastOpenedAt: "",
                  },
                )
              }
            >
              <Trash2 aria-hidden /> {t("vault.delete.action")}
            </Button>
          ) : null}
        </div>
        <DeleteVaultDialog
          target={deleting}
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
        />
      </section>
      <section id="encryption">
        <SectionTitle>{t("settings.encryption")}</SectionTitle>
        <p className="text-muted-foreground">{t("settings.encryption.body")}</p>
      </section>
    </>
  );
}
