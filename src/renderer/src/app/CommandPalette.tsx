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
} from "lucide-react";
import { invoke } from "../lib/casp";
import { useRouter } from "../lib/router";
import { useApp } from "../lib/store";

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
  const { t } = useI18n();
  const { navigate } = useRouter();
  const { vault } = useApp();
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
              return (
                <CommandItem
                  key={`${h.type}-${h.id}`}
                  value={`${h.title} ${h.subtitle} ${h.id}`}
                  onSelect={() => go(pathFor(h))}
                >
                  <Icon aria-hidden />
                  <span className="truncate">{h.title}</span>
                  <span className="text-muted-foreground ml-auto truncate text-xs">
                    {h.subtitle}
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
            <CommandItem onSelect={() => go("/?tour=1")}>
              <Compass aria-hidden /> {t("help.tour")}
            </CommandItem>
          </CommandGroup>
        ) : null}
        <CommandGroup heading={t("palette.goto")}>
          <CommandItem onSelect={() => go("/")}>
            <LayoutDashboard aria-hidden /> {t("nav.dashboard")}
          </CommandItem>
          <CommandItem onSelect={() => go("/subjects")}>
            <Users aria-hidden /> {t("nav.subjects")}
          </CommandItem>
          <CommandItem onSelect={() => go("/wallets")}>
            <Wallet aria-hidden /> {t("nav.wallets")}
          </CommandItem>
          <CommandItem onSelect={() => go("/transactions")}>
            <ArrowLeftRight aria-hidden /> {t("nav.transactions")}
          </CommandItem>
          <CommandItem onSelect={() => go("/cases")}>
            <FolderOpen aria-hidden /> {t("nav.cases")}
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
