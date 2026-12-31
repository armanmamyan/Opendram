import { useI18n } from "@apollo/kit";
import type { Route } from "../../lib/router";
import { isElectron } from "../../lib/casp";
import { useApp } from "../../lib/store";

/** Sub-pages of Settings, at `/settings/<id>`. */
export type SettingsPageId =
  | "general"
  | "shortcuts"
  | "account"
  | "providers"
  | "organization"
  | "compliance"
  | "jurisdiction"
  | "vault";

export interface SettingsPage {
  id: SettingsPageId;
  label: string;
  /** Shown under the page title when the page is a single section. */
  description?: string;
}

export interface SettingsGroup {
  id: "personal" | "desk";
  label: string;
  pages: SettingsPage[];
}

/** What the current vault and role may see; shared by the nav and the pages. */
export function useSettingsAccess() {
  const { vault, pack, workspace } = useApp();
  const role = workspace?.profile.role;
  const canManage = !workspace || role === "owner";
  return {
    canManage,
    showAccount: !workspace,
    showKyc: Boolean(vault) && canManage,
    showRisk: role !== "operator",
    showJurisdiction: canManage && Boolean(vault && pack),
    showTeam: isElectron,
  };
}

/**
 * Pages grouped by where the setting lives: with the person on this computer,
 * or in the desk's vault (shared with the team in a workspace).
 */
export function useSettingsGroups(): SettingsGroup[] {
  const { t } = useI18n();
  const { vault, workspace } = useApp();
  const access = useSettingsAccess();
  const page = (
    show: boolean,
    id: SettingsPageId,
    label: string,
    description?: string,
  ): SettingsPage[] => (show ? [{ id, label, description }] : []);
  return [
    {
      id: "personal",
      label: t("settings.group.personal"),
      pages: [
        ...page(true, "general", t("settings.general")),
        ...page(true, "shortcuts", t("shortcuts.title"), t("shortcuts.hint")),
        ...page(access.showAccount, "account", t("settings.account")),
        ...page(
          true,
          "providers",
          t("settings.providers"),
          t("ai.providers.hint"),
        ),
      ],
    },
    {
      id: "desk",
      label: vault?.displayName || workspace?.profile.name || t("settings.org"),
      pages: [
        ...page(access.canManage, "organization", t("settings.org")),
        ...page(
          access.showKyc || access.showRisk,
          "compliance",
          t("settings.compliance"),
        ),
        ...page(
          access.showJurisdiction,
          "jurisdiction",
          t("settings.jurisdiction"),
          t("settings.jurisdiction.hint"),
        ),
        ...page(
          true,
          "vault",
          t(workspace ? "workspace.title" : "settings.vault.short"),
        ),
      ],
    },
  ];
}

/**
 * Pages holding each `?section=` anchor, first visible one wins. Tours and
 * links elsewhere in the app address a section and never a page, so moving a
 * section to another page is a change here only.
 */
const SECTION_PAGES: Record<string, SettingsPageId[]> = {
  appearance: ["general"],
  language: ["general"],
  privacy: ["general"],
  "keyboard-shortcuts": ["shortcuts"],
  account: ["account"],
  providers: ["providers"],
  "desk-role": ["account"],
  team: ["account", "vault"],
  company: ["organization"],
  sumsub: ["compliance"],
  "kyc-default": ["compliance"],
  "risk-forms": ["compliance"],
  vault: ["vault"],
  encryption: ["vault"],
};

/** The page a route shows: its path, else its `?section=`, else the first. */
export function resolveSettingsPage(
  route: Route,
  groups: SettingsGroup[],
): SettingsPage {
  const pages = groups.flatMap((group) => group.pages);
  const find = (id: string | undefined) => pages.find((p) => p.id === id);
  const fromSection = (SECTION_PAGES[route.query.get("section") ?? ""] ?? [])
    .map(find)
    .find(Boolean);
  return (
    find(route.segments[1]) ??
    fromSection ??
    (route.query.get("open") === "1" ? find("vault") : undefined) ??
    pages[0]!
  );
}
