import { BrandLogo } from "../components/BrandLogo";
import { formatShortcut, resolveShortcuts } from "../../../shared/shortcuts";
import { useI18n } from "@apollo/kit";
import {
  ArrowLeftRight,
  Coins,
  Files,
  House,
  MessageSquare,
  Search,
  ClipboardList,
  Settings,
  SquarePen,
  Upload,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "@apollo/ui";
import { platform } from "../lib/casp";
import { useApp } from "../lib/store";
import { useRefRateText } from "../lib/useRefRateText";
import { Link, useRouter } from "../lib/router";
import { VaultSwitcher } from "./VaultSwitcher";
import { UpdateNotice } from "../components/UpdateNotice";

const pages = [
  ["/", "dashboard", House],
  ["/chat", "chat", MessageSquare],
  ["/subjects", "subjects", Users],
  ["/wallets", "wallets", Wallet],
  ["/transactions", "transactions", ArrowLeftRight],
  ["/orders", "orders", ClipboardList],
  ["/rates", "rates", Coins],
  ["/cases", "cases", Files],
  ["/exports", "exports", Upload],
] as const;
export function Sidebar({ onSearch }: { onSearch: () => void }) {
  const { t } = useI18n();
  const { workspace, naming, auth, settings } = useApp();
  const { route } = useRouter();
  const rateText = useRefRateText();
  const head = route.segments[0];
  const bindings = resolveShortcuts(settings?.shortcuts);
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
      <VaultSwitcher />
      <div className="sidebar-actions">
        {/* Always the core action; each page has its own "New …" button. */}
        <Link
          to="/transactions/new"
          className="sidebar-link"
          aria-current={
            head === "transactions" && route.segments[1] === "new"
              ? "page"
              : undefined
          }
        >
          <SquarePen aria-hidden />
          <span>{t("tx.new")}</span>
        </Link>
        <button className="sidebar-link" onClick={onSearch}>
          <Search aria-hidden />
          <span>{t("common.search")}</span>
          <kbd>{formatShortcut(bindings.palette, platform)}</kbd>
        </button>
      </div>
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
                : key === "rates"
                  ? rateText("nav.rates")
                  : t(`nav.${key}`)}
            </span>
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <UpdateNotice className="mx-1 mb-2 text-xs" />
        <Link
          to="/settings"
          className="sidebar-link"
          data-tour="rail-settings"
          aria-current={
            head === "settings" || head === "team" || head === "help"
              ? "page"
              : undefined
          }
        >
          <Settings aria-hidden />
          <span>{t("nav.settings")}</span>
        </Link>
        {workspace ? (
          <Link to="/team" className="sidebar-account">
            <UserRound aria-hidden />
            <span className="min-w-0">
              <span className="block truncate">{workspace.profile.email}</span>
              <small role="status">
                {t(
                  workspace.offline
                    ? "workspace.reconnecting"
                    : `workspace.role.${workspace.profile.role}`,
                )}
              </small>
            </span>
          </Link>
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
