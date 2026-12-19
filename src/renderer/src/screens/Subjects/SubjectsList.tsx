import { toast } from "sonner";
import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  DOC_TYPES,
  KYC_LEVELS,
  KYC_STATUSES,
  RISK_LEVELS,
  SUBJECT_KINDS,
  SUBJECT_STATUSES,
  type Subject,
} from "@apollo/engine/schema";
import type { SubjectListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileText, Link2, Paperclip, Plus, Trash2, Users } from "lucide-react";
import { call, failureMessage, isElectron } from "../../lib/casp";
import { useOp, useApp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import {
  Address,
  ConfirmDialog,
  DataTable,
  EmptyState,
  EnumSelect,
  ErrorBanner,
  Field,
  LocalNo,
  Money,
  OtherFields,
  Pill,
  SectionTitle,
  failureOf,
  otherFields,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { SubjectFormDialog } from "./SubjectFormDialog";
import { kycResultQuery } from "./new-user-kyc";
import { KycBadge } from "../../components/kyc";

export function SubjectsList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { naming } = useApp();
  const { route, navigate, setQuery } = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [kyc, setKyc] = useState<string>("all");
  const { data, loading, error } = useOp(
    () =>
      call("subject.list", {
        query: q,
        status: status as never,
        ...(kyc !== "all" ? { kycStatus: kyc as never } : {}),
      }),
    [q, status, kyc],
  );
  const [formOpen, setFormOpen] = useState(route.query.get("new") === "1");
  useEffect(() => setFormOpen(route.query.get("new") === "1"), [route.query]);

  const columns: Column<SubjectListItem>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (s) => <LocalNo n={s.localNo} />,
    },
    {
      key: "name",
      header: t("subjects.col.name"),
      cell: (s) => <span className="font-medium">{s.displayName}</span>,
    },
    {
      key: "kind",
      header: t("common.kind"),
      cell: (s) => (
        <span className="text-muted-foreground">
          {enumLabel(s.kind, locale)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("common.status"),
      cell: (s) => <Pill kind="subject" value={s.status} />,
    },
    {
      key: "kyc",
      header: t("subjects.col.kyc"),
      cell: (s) => (
        <span data-tour="subject-kyc">
          <KycBadge status={s.kycStatus} overridden={s.kycOverridden} />
        </span>
      ),
    },
    {
      key: "risk",
      header: t("common.risk"),
      cell: (s) => <Pill kind="risk" value={s.risk} />,
    },
    {
      key: "wallets",
      header: t("subjects.col.wallets"),
      align: "right",
      cell: (s) => <span className="num">{s.walletCount}</span>,
    },
    {
      key: "txs",
      header: t("subjects.col.txs"),
      align: "right",
      cell: (s) => <span className="num">{s.txCount}</span>,
    },
    {
      key: "files",
      header: t("subjects.col.files"),
      align: "right",
      cell: (s) => <span className="num">{s.fileCount}</span>,
    },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title={naming?.subjects ?? t("subjects.title")}
        description={t("subjects.description")}
        actions={
          <Button onClick={() => setFormOpen(true)} data-tour="new-user-button">
            <Plus aria-hidden /> {t("subjects.new")}
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("subjects.search")}
          placeholder={t("subjects.search")}
          title={t("subjects.search")}
          className="h-8 w-96 max-w-full"
        />
        <SelectField
          value={status}
          aria-label={t("common.status")}
          onValueChange={(value) => setStatus(value)}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
        >
          <SelectOption value="all">{t("common.all")}</SelectOption>
          {SUBJECT_STATUSES.map((s) => (
            <SelectOption key={s} value={s}>
              {enumLabel(s, locale)}
            </SelectOption>
          ))}
        </SelectField>
        <SelectField
          value={kyc}
          aria-label={t("subjects.filter.kyc")}
          onValueChange={(value) => setKyc(value)}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
        >
          <SelectOption value="all">{t("subjects.filter.kycAll")}</SelectOption>
          {KYC_STATUSES.filter((s) => s !== "overridden").map((s) => (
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
              ? ["name", "status", "kyc"].map((key) =>
                  columns.find((column) => column.key === key)!,
                )
              : columns
          }
          selectedKey={route.segments[1]}
          rowKey={(s) => s.id}
          onOpen={(s) => navigate(`/subjects/${s.id}`)}
          empty={
            <EmptyState
              icon={Users}
              title={t("subjects.empty")}
              action={
                <Button size="sm" onClick={() => setFormOpen(true)}>
                  <Plus aria-hidden /> {t("subjects.new")}
                </Button>
              }
            />
          }
        />
      </div>
      <SubjectFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o && route.query.get("new") === "1")
            setQuery({ new: null }, { replace: true });
        }}
        onSaved={(s, kycResult) =>
          navigate(`/subjects/${s.id}${kycResultQuery(kycResult)}`)
        }
      />
    </div>
  );
}
