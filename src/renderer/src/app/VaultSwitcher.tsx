import { useState } from "react";
import { useI18n } from "@apollo/kit";
import {
  ChevronsUpDown,
  Cloud,
  FolderOpen,
  HardDrive,
  LayoutGrid,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  connectionKey,
  type SavedWorkspaceInfo,
} from "../../../shared/workspace";
import { call, isElectron } from "../lib/casp";
import { useApp } from "../lib/store";
import { useVaultSwitch } from "../lib/useVaultSwitch";

/** Sidebar header: what is open, and every way to switch to something else. */
export function VaultSwitcher() {
  const { t } = useI18n();
  const { vault, workspace, recents } = useApp();
  const { openPath, openFolder, openWorkspace, toStart } = useVaultSwitch();
  const [saved, setSaved] = useState<SavedWorkspaceInfo[]>([]);

  const name =
    workspace?.profile.name ?? vault?.displayName ?? t("desktop.workspace");
  const otherVaults = recents
    .filter((r) => workspace || r.path !== vault?.path)
    .slice(0, 5);
  const otherWorkspaces = saved.filter(
    (target) =>
      !workspace || connectionKey(target) !== connectionKey(workspace),
  );

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open && isElectron)
          void call("workspace.list")
            .then(setSaved)
            .catch(() => setSaved([]));
      }}
    >
      <DropdownMenuTrigger
        className="sidebar-vault titlebar-no-drag"
        data-tour="vault-name"
        aria-label={t("switcher.label")}
        title={t("switcher.label")}
      >
        {workspace ? <Cloud aria-hidden /> : <HardDrive aria-hidden />}
        <span className="min-w-0 flex-1 text-left">
          <span className="block truncate">{name}</span>
          <small className="block truncate">
            {t(workspace ? "workspace.title" : "switcher.local")}
          </small>
        </span>
        <ChevronsUpDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {otherVaults.length > 0 && (
          <>
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              {t("switcher.vaults")}
            </DropdownMenuLabel>
            {otherVaults.map((r) => (
              <DropdownMenuItem
                key={r.path}
                onSelect={() => void openPath(r.path)}
              >
                <HardDrive aria-hidden />
                <span className="truncate">
                  {r.displayName}
                  {r.archived ? ` · ${t("workspace.archived")}` : ""}
                </span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        {otherWorkspaces.length > 0 && (
          <>
            {otherVaults.length > 0 && <DropdownMenuSeparator />}
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              {t("switcher.workspaces")}
            </DropdownMenuLabel>
            {otherWorkspaces.map((target) => (
              <DropdownMenuItem
                key={connectionKey(target)}
                onSelect={() => void openWorkspace(target)}
              >
                <Cloud aria-hidden />
                <span className="truncate">{target.name}</span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        {(otherVaults.length > 0 || otherWorkspaces.length > 0) && (
          <DropdownMenuSeparator />
        )}
        <DropdownMenuItem onSelect={() => void openFolder()}>
          <FolderOpen aria-hidden />
          {t("switcher.openFolder")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void toStart()}>
          <LayoutGrid aria-hidden />
          {t("switcher.start")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
