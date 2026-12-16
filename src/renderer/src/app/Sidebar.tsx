import { BrandLogo } from "../components/BrandLogo";
import { formatShortcut, resolveShortcuts } from "../../../shared/shortcuts";
import { useI18n } from "@apollo/kit";
import {
  ArrowLeftRight,
  ChevronDown,
  Coins,
  CircleHelp,
  Clock3,
  Files,
  FolderOpen,
  House,
  Search,
  ShoppingCart,
  Settings,
  SquarePen,
  Upload,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@apollo/ui";
import { call, platform } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { Link, useRouter } from "../lib/router";

const pages = [
  ["/", "dashboard", House],
  ["/subjects", "subjects", Users],
  ["/wallets", "wallets", Wallet],
  ["/transactions", "transactions", ArrowLeftRight],
  ["/orders", "orders", ShoppingCart],
  ["/rates", "rates", Coins],
  ["/cases", "cases", Files],
  ["/exports", "exports", Upload],
] as const;
export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const { t } = useI18n();
  const {
    vault,
    workspace,
    showWorkspace,
    naming,
    auth,
    recents,
    openVault,
    settings,
  } = useApp();
  const { route, navigate } = useRouter();
  const head = route.segments[0];
  const bindings = resolveShortcuts(settings?.shortcuts);
  const { data: subjects } = useOp(
    () => call("subject.list", { limit: 4 }),
    [],
  );
  const create =
    head === "subjects"
      ? ["/subjects?new=1", "subjects.new"]
      : head === "wallets"
        ? ["/wallets?new=1", "wallets.new"]
        : head === "cases"
          ? ["/cases?new=1", "cases.new"]
          : head === "orders"
            ? ["/orders?new=1", "orders.new"]
            : !head || head === "transactions"
              ? ["/transactions/new", "tx.new"]
              : null;
  const signedIn = auth?.state === "signedIn" || auth?.state === "offlineGrace";
  return (
    <div className="sidebar-inner">
      <div
        className={cn(
          "sidebar-titlebar titlebar-drag",
          platform === "darwin" && "sidebar-titlebar-mac",
        )}
      >
        <BrandLogo className="w-24" />
      </div>
      <div className="sidebar-actions">
        {create && (
          <button className="sidebar-link" onClick={() => navigate(create[0]!)}>
            <SquarePen aria-hidden />
            <span>{t(create[1]!)}</span>
            <kbd>{formatShortcut(bindings["record.new"], platform)}</kbd>
          </button>
        )}
        <button className="sidebar-link" onClick={onSearch}>
          <Search aria-hidden />
          <span>{t("common.search")}</span>
          <kbd>{formatShortcut(bindings.palette, platform)}</kbd>
        </button>
      </div>
      <details className="sidebar-vault" data-tour="vault-name">
        <summary>
          <span className="truncate">
            {vault?.displayName ?? t("desktop.workspace")}
          </span>
          <ChevronDown aria-hidden />
        </summary>
        <div className="sidebar-vault-menu">
          {recents
            .filter((r) => r.path !== vault?.path)
            .slice(0, 5)
            .map((r) => (
              <button
                key={r.path}
                onClick={() => void openVault(r.path).then(() => navigate("/"))}
              >
                <FolderOpen aria-hidden />
                <span className="truncate">
                  {r.displayName}
                  {r.archived ? ` · ${t("workspace.archived")}` : ""}
                </span>
              </button>
            ))}
          <button onClick={showWorkspace}>{t("workspace.title")}</button>
          <button onClick={() => navigate("/settings?open=1")}>
            {t("settings.vault.switch")}…
          </button>
        </div>
      </details>
      <nav aria-label={t("desktop.workspace")} className="sidebar-nav">
        {pages.map(([to, key, Icon]) => (
          <Link
            key={key}
            to={to}
            data-tour={`rail-${key}`}
            className="sidebar-link"
            aria-current={
              (to === "/" ? !head : head === to.slice(1)) ? "page" : undefined
            }
          >
            <Icon aria-hidden />
            <span>
              {naming &&
              ["subjects", "wallets", "transactions", "cases"].includes(key)
                ? naming[
                    key as "subjects" | "wallets" | "transactions" | "cases"
                  ]
                : t(`nav.${key}`)}
            </span>
          </Link>
        ))}
      </nav>
      {subjects?.length ? (
        <section className="sidebar-recent">
          <p className="sidebar-caption">{t("desktop.usersQuickAccess")}</p>
          {subjects.map((s) => (
            <Link
              className="sidebar-link"
              key={s.id}
              to={`/subjects/${s.id}`}
              aria-current={route.segments[1] === s.id ? "page" : undefined}
            >
              <Clock3 aria-hidden />
              <span className="truncate">{s.displayName}</span>
            </Link>
          ))}
        </section>
      ) : null}
      <div className="sidebar-bottom">
        <Link
          to="/help"
          className="sidebar-link"
          data-tour="rail-help"
          aria-current={head === "help" ? "page" : undefined}
        >
          <CircleHelp aria-hidden />
          <span>{t("nav.help")}</span>
        </Link>
        <Link
          to="/settings"
          className="sidebar-link"
          data-tour="rail-settings"
          aria-current={head === "settings" ? "page" : undefined}
        >
          <Settings aria-hidden />
          <span>{t("nav.settings")}</span>
        </Link>
        {workspace ? (
          <button
            type="button"
            className="sidebar-account text-left"
            onClick={showWorkspace}
          >
            <UserRound aria-hidden />
            <span className="min-w-0">
              <span className="block truncate">{workspace.profile.email}</span>
              <small>{t(`workspace.role.${workspace.profile.role}`)}</small>
            </span>
          </button>
        ) : (
          <Link
            to="/settings?section=account"
            className="sidebar-account"
            data-tour="offline-badge"
          >
            <UserRound aria-hidden />
            <span className="min-w-0">
              <span className="block truncate">
                {signedIn
                  ? (auth?.email ?? t("settings.account"))
                  : t("settings.account.guest")}
              </span>
              <small>
                {auth?.state === "offlineGrace"
                  ? t("app.offline")
                  : t("app.local")}
              </small>
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
