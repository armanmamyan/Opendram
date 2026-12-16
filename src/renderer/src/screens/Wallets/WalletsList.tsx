import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import { Input, Checkbox } from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  ADDRESS_TYPES,
  CHAINS,
  RISK_LEVELS,
  WALLET_STATUSES,
  type Wallet,
} from "@apollo/engine/schema";
import type { WalletListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Link2, Plus, Wallet as WalletIcon } from "lucide-react";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import {
  Address,
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Money,
  Pill,
  SectionTitle,
  failureOf,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { WalletFormDialog } from "./WalletFormDialog";

export function WalletsList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { naming } = useApp();
  const { route, navigate, setQuery } = useRouter();
  const [q, setQ] = useState("");
  const [unlinked, setUnlinked] = useState(
    () => route.query.get("unlinked") === "1",
  );
  const { data, loading, error } = useOp(
    () => call("wallet.list", { query: q, unlinkedOnly: unlinked }),
    [q, unlinked],
  );
  const [formOpen, setFormOpen] = useState(route.query.get("new") === "1");
  useEffect(() => setFormOpen(route.query.get("new") === "1"), [route.query]);
  useEffect(() => {
    setUnlinked(route.query.get("unlinked") === "1");
  }, [route.query]);

  const columns: Column<WalletListItem>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (w) => <LocalNo n={w.localNo} />,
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
    {
      key: "label",
      header: t("wallets.col.label"),
      cell: (w) => (
        <span>
          <span className="block font-medium">
            {w.label || enumLabel(w.chain, locale)}
          </span>
          <span className="text-muted-foreground block text-xs">
            {w.address.slice(0, 10)}…{w.address.slice(-6)}
          </span>
        </span>
      ),
    },
    {
      key: "subjects",
      header: t("wallets.col.subjects"),
      cell: (w) =>
        w.subjectNames.length ? (
          <span className="truncate">{w.subjectNames.join(", ")}</span>
        ) : (
          <span className="text-warning-foreground">0</span>
        ),
    },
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

  return (
    <div className="p-6">
      <PageHeader
        title={naming?.wallets ?? t("wallets.title")}
        description={t("wallets.description")}
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus aria-hidden /> {t("wallets.new")}
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("common.search")}
          placeholder={t("common.search")}
          className="mono h-8 w-72"
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={unlinked}
            onCheckedChange={(value) => {
              const on = value === true;
              setUnlinked(on);
              setQuery({ unlinked: on ? "1" : null }, { replace: true });
            }}
          />{" "}
          {t("wallets.filter.unlinkedOnly")}
        </label>
      </div>
      <ErrorBanner message={error} />
      <div className="border-border bg-card rounded-md border">
        <DataTable
          rows={data ?? []}
          loading={loading}
          columns={
            route.segments[1]
              ? ["label", "chain", "screening"].map((key) =>
                  columns.find((column) => column.key === key)!,
                )
              : columns
          }
          selectedKey={route.segments[1]}
          rowKey={(w) => w.id}
          onOpen={(w) => navigate(`/wallets/${w.id}`)}
          empty={
            <EmptyState
              icon={WalletIcon}
              title={t("wallets.empty")}
              action={
                <Button size="sm" onClick={() => setFormOpen(true)}>
                  <Plus aria-hidden /> {t("wallets.new")}
                </Button>
              }
            />
          }
        />
      </div>
      <WalletFormDialog
        open={formOpen}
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
