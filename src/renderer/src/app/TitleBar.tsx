import { useI18n } from "@apollo/kit";
import { Command } from "lucide-react";
import { platform } from "../lib/casp";
import { useRouter } from "../lib/router";
import { useApp } from "../lib/store";
export function TitleBar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useI18n();
  const { route } = useRouter();
  const { naming } = useApp();
  const head = route.segments[0] ?? "dashboard";
  const title =
    naming && ["subjects", "wallets", "transactions", "cases"].includes(head)
      ? naming[head as "subjects" | "wallets" | "transactions" | "cases"]
      : t(`nav.${head}`);
  return (
    <header
      className="desktop-titlebar titlebar-drag"
      style={platform === "win32" ? { paddingRight: 150 } : undefined}
    >
      <span>{title}</span>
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
