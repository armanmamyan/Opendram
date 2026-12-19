import { Input } from "../../components/controls";
import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import type { WalletListItem, WalletOwner } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Wallet as WalletIcon } from "lucide-react";
import { call } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import {
  Address,
  DataTable,
  EmptyState,
  ErrorBanner,
  LocalNo,
  Pill,
  useLocale,
  type Column,
} from "../../components/bits";
import { enumLabel } from "../../i18n";
import { WalletFormDialog } from "./WalletFormDialog";

const OWNERS: readonly WalletOwner[] = [
  "organization",
  "customer",
  "unassigned",
];

/**
 * Wallets are kept apart by owner: the organization's own wallets, wallets
 * that belong to customers, and wallets nobody has been assigned to yet.
 */
export function WalletsList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { naming } = useApp();
  const { route, navigate, setQuery } = useRouter();
  const [q, setQ] = useState("");
  const { data, loading, error } = useOp(
    () => call("wallet.list", { query: q }),
    [q],
  );
  const [formOpen, setFormOpen] = useState(route.query.get("new") === "1");
  useEffect(() => setFormOpen(route.query.get("new") === "1"), [route.query]);

  const selectedId = route.segments[1];
  const asked = route.query.get("owner") as WalletOwner | null;
  // An open wallet picks the tab it lives in.
  const owner: WalletOwner =
    asked && OWNERS.includes(asked)
      ? asked
      : ((data ?? []).find((w) => w.id === selectedId)?.owner ??
        "organization");
  const count = (o: WalletOwner) =>
    (data ?? []).filter((w) => w.owner === o).length;
  const rows = (data ?? []).filter((w) => w.owner === owner);

  const columns: Column<WalletListItem>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (w) => <LocalNo n={w.localNo} />,
    },
    {
      key: "label",
      header: t("wallets.col.label"),
      cell: (w) => (
        <span className="font-medium">
          {w.label || enumLabel(w.chain, locale)}
        </span>
      ),
    },
    {
      key: "address",
      header: t("wallets.col.address"),
      cell: (w) => <Address value={w.address} />,
    },
    {
      key: "chain",
      header: t("wallets.col.chain"),
      cell: (w) => enumLabel(w.chain, locale),
    },
    ...(owner === "customer"
      ? [
          {
            key: "subjects",
            header: t("wallets.col.subjects"),
            cell: (w: WalletListItem) => (
              <span className="truncate">{w.subjectNames.join(", ")}</span>
            ),
          } as const,
        ]
      : []),
    {
      key: "txs",
      header: t("subjects.col.txs"),
      align: "right",
      cell: (w) => <span className="num">{w.txCount}</span>,
    },
    {
      key: "risk",
      header: t("common.risk"),
      cell: (w) => <Pill kind="risk" value={w.risk} />,
    },
    {
      key: "screening",
      header: t("wallets.col.screening"),
      cell: (w) => <Pill kind="screening" value={w.screening.result} />,
    },
  ];

  const newButton = (size?: "sm") => (
    <Button size={size} onClick={() => setFormOpen(true)}>
      <Plus aria-hidden /> {t("wallets.new")}
    </Button>
  );

  return (
    <div className="p-6">
      <PageHeader
        title={naming?.wallets ?? t("wallets.title")}
        description={t("wallets.description")}
        actions={newButton()}
      />
      <Tabs
        value={owner}
        onValueChange={(v) => setQuery({ owner: v }, { replace: true })}
        className="mb-3"
      >
        <TabsList>
          {OWNERS.map((o) => (
            <TabsTrigger key={o} value={o}>
              {t(`wallets.owner.${o}`)}{" "}
              <span
                className={`num ml-1 ${o === "unassigned" && count(o) > 0 ? "text-warning-text" : "text-muted-foreground"}`}
              >
                {data ? count(o) : ""}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("wallets.search")}
          placeholder={t("wallets.search")}
          className="h-8 w-80"
        />
        <p className="text-muted-foreground text-xs">
          {t(`wallets.owner.${owner}.hint`)}
        </p>
      </div>
      <ErrorBanner message={error} />
      <div className="border-border bg-card rounded-md border">
        <DataTable
          rows={rows}
          loading={loading}
          columns={
            selectedId
              ? ["label", "chain", "screening"].map((key) =>
                  columns.find((column) => column.key === key)!,
                )
              : columns
          }
          selectedKey={selectedId}
          rowKey={(w) => w.id}
          onOpen={(w) => navigate(`/wallets/${w.id}?owner=${owner}`)}
          empty={
            <EmptyState
              icon={WalletIcon}
              title={t(
                q.trim() ? "common.noResults" : `wallets.owner.${owner}.empty`,
              )}
              action={owner === "unassigned" ? undefined : newButton("sm")}
            />
          }
        />
      </div>
      <WalletFormDialog
        open={formOpen}
        defaultOwner={owner === "organization" ? "organization" : "customer"}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o && route.query.get("new") === "1")
            setQuery({ new: null }, { replace: true });
        }}
        onSaved={(w) => navigate(`/wallets/${w.id}`)}
      />
    </div>
  );
}
