import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { SearchHit } from "@apollo/engine";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  ArrowLeftRight,
  FolderOpen,
  Plus,
  Upload,
  Users,
  Wallet,
  CircleHelp,
  Settings,
  LayoutDashboard,
  Compass,
  Coins,
  HardDrive,
  LayoutGrid,
  MessageSquare,
  ClipboardList,
} from "lucide-react";
import { invoke, isElectron } from "../lib/casp";
import { useRouter } from "../lib/router";
import { searchLabels } from "../lib/search-labels";
import { useApp } from "../lib/store";
import { useRefRateText } from "../lib/useRefRateText";
import { useVaultSwitch } from "../lib/useVaultSwitch";

/** ⌘K: navigation + actions + live search over subjects, wallets, txs, cases. */
export function CommandPalette({
  open,
  mode,
  onOpenChange,
}: {
  open: boolean;
  mode: "commands" | "search";
  onOpenChange: (o: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const { navigate } = useRouter();
  const { vault, naming } = useApp();
  const rateText = useRefRateText();
  const { openFolder, toStart } = useVaultSwitch();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  useEffect(() => {
    if (!open || !vault || q.trim().length < 2) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const h = setTimeout(async () => {
      const r = await invoke("search", { q, limit: 12 });
      if (!cancelled && r.ok) setHits(r.data);
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [q, open, vault]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };
  const iconFor = (type: SearchHit["type"]) =>
    type === "subject"
      ? Users
      : type === "wallet"
        ? Wallet
        : type === "tx"
          ? ArrowLeftRight
          : FolderOpen;
  const pathFor = (h: SearchHit) =>
    h.type === "subject"
      ? `/subjects/${h.id}`
      : h.type === "wallet"
        ? `/wallets/${h.id}`
        : h.type === "tx"
          ? `/transactions/${h.id}`
          : `/cases/${h.id}`;

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        className="desktop-command-input"
        autoFocus
        placeholder={
          mode === "search"
            ? t("common.searchPlaceholder")
            : `${t("common.palette")}…`
        }
        value={q}
        onValueChange={setQ}
      />
      <CommandList>
        <CommandEmpty>{t("common.noResults")}</CommandEmpty>
        {hits.length > 0 ? (
          <CommandGroup heading={t("palette.recent")}>
            {hits.map((h) => {
              const Icon = iconFor(h.type);
              const { title, subtitle } = searchLabels(h, locale);
              return (
                <CommandItem
                  key={`${h.type}-${h.id}`}
                  value={`${title} ${subtitle} ${h.id}`}
                  keywords={[h.title, h.subtitle]}
                  onSelect={() => go(pathFor(h))}
                >
                  <Icon aria-hidden />
                  <span className="truncate">{title}</span>
                  <span className="text-muted-foreground ml-auto truncate text-xs">
                    {subtitle}
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}
        {vault ? (
          <CommandGroup heading={t("palette.actions")}>
            <CommandItem onSelect={() => go("/transactions/new")}>
              <Plus aria-hidden /> {t("tx.new")}
            </CommandItem>
            <CommandItem onSelect={() => go("/subjects?new=1")}>
              <Plus aria-hidden /> {t("subjects.new")}
            </CommandItem>
            <CommandItem onSelect={() => go("/wallets?new=1")}>
              <Plus aria-hidden /> {t("wallets.new")}
            </CommandItem>
            {isElectron && (
              <CommandItem
                keywords={[
                  "Supabase",
                  t("workspace.invite"),
                  t("workspace.join"),
                ]}
                onSelect={() => go("/team")}
              >
                <Users aria-hidden /> {t("workspace.title")}
              </CommandItem>
            )}
            <CommandItem onSelect={() => go("/?tour=1")}>
              <Compass aria-hidden /> {t("help.tour")}
            </CommandItem>
            <CommandItem
              onSelect={() => {
                onOpenChange(false);
                void openFolder();
              }}
            >
              <HardDrive aria-hidden /> {t("switcher.openFolder")}
            </CommandItem>
            <CommandItem
              onSelect={() => {
                onOpenChange(false);
                void toStart();
              }}
            >
              <LayoutGrid aria-hidden /> {t("switcher.start")}
            </CommandItem>
          </CommandGroup>
        ) : null}
        <CommandGroup heading={t("palette.goto")}>
          <CommandItem onSelect={() => go("/")}>
            <LayoutDashboard aria-hidden /> {t("nav.dashboard")}
          </CommandItem>
          <CommandItem onSelect={() => go("/chat")}>
            <MessageSquare aria-hidden /> {t("nav.chat")}
          </CommandItem>
          <CommandItem onSelect={() => go("/subjects")}>
            <Users aria-hidden /> {naming?.subjects ?? t("nav.subjects")}
          </CommandItem>
          <CommandItem onSelect={() => go("/wallets")}>
            <Wallet aria-hidden /> {naming?.wallets ?? t("nav.wallets")}
          </CommandItem>
          <CommandItem onSelect={() => go("/transactions")}>
            <ArrowLeftRight aria-hidden />{" "}
            {naming?.transactions ?? t("nav.transactions")}
          </CommandItem>
          <CommandItem onSelect={() => go("/orders")}>
            <ClipboardList aria-hidden /> {t("nav.orders")}
          </CommandItem>
          <CommandItem onSelect={() => go("/rates")}>
            <Coins aria-hidden /> {rateText("nav.rates")}
          </CommandItem>
          <CommandItem onSelect={() => go("/cases")}>
            <FolderOpen aria-hidden /> {naming?.cases ?? t("nav.cases")}
          </CommandItem>
          <CommandItem onSelect={() => go("/exports")}>
            <Upload aria-hidden /> {t("nav.exports")}
          </CommandItem>
          <CommandItem onSelect={() => go("/settings")}>
            <Settings aria-hidden /> {t("nav.settings")}
          </CommandItem>
          <CommandItem onSelect={() => go("/help")}>
            <CircleHelp aria-hidden /> {t("nav.help")}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
