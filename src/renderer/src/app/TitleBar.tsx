import { useI18n } from "@apollo/kit";
import { ChevronLeft, ChevronRight, Command } from "lucide-react";
import { platform } from "../lib/casp";
import { useRouter } from "../lib/router";
import { useApp } from "../lib/store";
export function TitleBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useI18n();
  const { route, back, forward, canBack, canForward } = useRouter();
  const { naming, workspace } = useApp();
  const head = route.segments[0] ?? "dashboard";
  const title =
    naming && ["subjects", "wallets", "transactions", "cases"].includes(head)
      ? naming[head as "subjects" | "wallets" | "transactions" | "cases"]
      : head === "team"
        ? t(
            workspace?.profile.role === "owner"
              ? "workspace.team"
              : "workspace.title",
          )
        : t(`nav.${head}`);
  return (
    <header
      className="desktop-titlebar titlebar-drag"
      style={platform === "win32" ? { paddingRight: 150 } : undefined}
    >
      <div className="titlebar-no-drag flex items-center gap-0.5">
        <button
          onClick={back}
          disabled={!canBack}
          className="desktop-icon-button disabled:opacity-35"
          aria-label={t("desktop.back")}
          title={`${t("desktop.back")} (${platform === "darwin" ? "⌘[" : "Alt+←"})`}
        >
          <ChevronLeft aria-hidden />
        </button>
        <button
          onClick={forward}
          disabled={!canForward}
          className="desktop-icon-button disabled:opacity-35"
          aria-label={t("desktop.forward")}
          title={`${t("desktop.forward")} (${platform === "darwin" ? "⌘]" : "Alt+→"})`}
        >
          <ChevronRight aria-hidden />
        </button>
      </div>
      <span className="min-w-0 flex-1 truncate">{title}</span>
      <button
        onClick={onOpenPalette}
        className="titlebar-no-drag desktop-icon-button"
        aria-label={t("common.palette")}
        title={t("common.palette")}
      >
        <Command aria-hidden />
      </button>
    </header>
  );
}
