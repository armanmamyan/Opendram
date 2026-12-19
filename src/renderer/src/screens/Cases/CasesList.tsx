import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import { Input, SelectField, SelectOption } from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  CASE_KINDS,
  CASE_STATUSES,
  type CaseRecordMeta,
} from "@apollo/engine/schema";
import type { CaseListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FolderOpen, Plus } from "lucide-react";
import { call } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import {
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Pill,
  failureOf,
  useLocale,
  type Column,
} from "../../components/bits";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { CaseFormDialog } from "./CaseFormDialog";

export function CasesList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { naming } = useApp();
  const { route, navigate, setQuery } = useRouter();
  const [status, setStatus] = useState("all");
  const { data, loading, error } = useOp(
    () => call("case.list", { status }),
    [status],
  );
  const [formOpen, setFormOpen] = useState(route.query.get("new") === "1");
  useEffect(() => setFormOpen(route.query.get("new") === "1"), [route.query]);
  const columns: Column<CaseListItem>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (c) => <LocalNo n={c.localNo} />,
    },
    {
      key: "title",
      header: t("cases.col.title"),
      cell: (c) => <span className="font-medium">{c.title}</span>,
    },
    {
      key: "kind",
      header: t("common.kind"),
      cell: (c) => enumLabel(c.kind, locale),
    },
    {
      key: "status",
      header: t("common.status"),
      cell: (c) => <Pill kind="case" value={c.status} />,
    },
    {
      key: "subject",
      header: t("cases.form.subject"),
      cell: (c) => c.subjectName ?? "—",
    },
    {
      key: "wallet",
      header: t("cases.form.wallet"),
      cell: (c) => (
        <span
          className="mono block max-w-[180px] truncate"
          title={c.walletLabel ?? undefined}
        >
          {c.walletLabel ?? "—"}
        </span>
      ),
    },
    {
      key: "tx",
      header: t("cases.form.tx"),
      cell: (c) =>
        c.txLocalNo ? <span className="num">#{c.txLocalNo}</span> : "—",
    },
    {
      key: "opened",
      header: t("cases.col.opened"),
      cell: (c) => (
        <span className="num">{fmtDateTime(c.openedAt, locale)}</span>
      ),
    },
  ];
  return (
    <div className="p-6">
      <PageHeader
        title={naming?.cases ?? t("cases.title")}
        description={t("cases.description")}
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus aria-hidden /> {t("cases.new")}
          </Button>
        }
      />
      <div className="mb-3">
        <SelectField
          value={status}
          aria-label={t("common.status")}
          onValueChange={(value) => setStatus(value)}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
        >
          <SelectOption value="all">{t("common.all")}</SelectOption>
          {CASE_STATUSES.map((s) => (
            <SelectOption key={s} value={s}>
              {enumLabel(s, locale)}
            </SelectOption>
          ))}
        </SelectField>
      </div>
      <ErrorBanner message={error} />
      <div className="border-border bg-card rounded-md border">
        <DataTable
          rows={data ?? []}
          loading={loading}
          columns={
            route.segments[1]
              ? ["title", "status", "subject"].map((key) =>
                  columns.find((column) => column.key === key)!,
                )
              : columns
          }
          selectedKey={route.segments[1]}
          rowKey={(c) => c.id}
          onOpen={(c) => navigate(`/cases/${c.id}`)}
          empty={
            <EmptyState
              icon={FolderOpen}
              title={t("cases.empty")}
              action={
                <Button size="sm" onClick={() => setFormOpen(true)}>
                  <Plus aria-hidden /> {t("cases.new")}
                </Button>
              }
            />
          }
        />
      </div>
      <CaseFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o && route.query.get("new") === "1")
            setQuery({ new: null }, { replace: true });
        }}
        onSaved={(c) => navigate(`/cases/${c.id}`)}
      />
    </div>
  );
}
