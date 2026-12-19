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
import { NotesEditor } from "./NotesEditor";
import { WalletFormDialog } from "../Wallets/WalletFormDialog";
import { OpenCases } from "../../components/OpenCases";
import { SubjectFormDialog } from "./SubjectFormDialog";
import { KycPanel } from "./KycPanel";
import { KycBadge } from "../../components/kyc";
import { RiskAssessments } from "../../components/risk";
import { DossierDialog, ExportMenu } from "../../components/exports";

export function SubjectDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const { workspace } = useApp();
  const mayReadEvidence = workspace?.profile.role !== "operator";
  const locale = useLocale();
  const { route, navigate, setQuery } = useRouter();
  const { data, error, reload } = useOp(
    () => call("graph.forSubject", { id }),
    [id],
  );
  const { data: files } = useOp(
    () => call("subject.files.list", { subjectId: id }),
    [id],
  );
  const [attach, setAttach] = useState<AttachMode | null>(null);
  const [newWallet, setNewWallet] = useState(false);
  const [edit, setEdit] = useState(false);
  const [closing, setClosing] = useState(false);
  const [dossier, setDossier] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [fileKind, setFileKind] = useState("id_front");
  const [fileFailure, setFileFailure] = useState<EngineFailure | null>(null);
  const tab = route.query.get("tab") ?? "overview";
  const setTab = (v: string) => setQuery({ tab: v }, { replace: true });

  if (error && !data)
    return (
      <div className="p-6">
        <ErrorBanner message={error} />
      </div>
    );
  if (!data)
    return (
      <div className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  const s = data.subject;
  const seed = s.seed;

  async function attachPaths(paths: string[]) {
    setFileFailure(null);
    for (const p of paths) {
      try {
        await call("subject.attachFile", {
          subjectId: id,
          path: p,
          kind: fileKind,
        });
      } catch (err) {
        setFileFailure(failureOf(err));
      }
    }
    reload();
  }

  const overviewRows: [string, string][] = [
    [t("common.kind"), enumLabel(s.kind, locale)],
    [t("subjects.form.legalName"), s.legalName],
    [t("subjects.form.firstName"), s.firstName],
    [t("subjects.form.lastName"), s.lastName],
    [t("subjects.form.patronymic"), s.patronymic],
    [t("subjects.form.dob"), fmtDate(s.dob, locale)],
    [t("subjects.form.nationality"), s.nationality],
    [t("subjects.form.residency"), s.residency],
    [t("subjects.form.docType"), enumLabel(s.docType, locale)],
    [t("subjects.form.docNumber"), s.docNumber],
    [t("subjects.form.docCountry"), s.docCountry],
    [t("subjects.form.docExpires"), fmtDate(s.docExpires, locale)],
    [t("subjects.form.email"), s.email],
    [t("subjects.form.phone"), s.phone],
    [t("subjects.form.address"), s.address],
    [t("subjects.form.taxId"), s.taxId],
    [t("subjects.form.registrationNumber"), s.registrationNumber],
    [t("subjects.form.kycLevel"), enumLabel(s.kycLevel, locale)],
    [t("kyc.panel.verifiedAt"), fmtDateTime(s.verifiedAt, locale)],
    [t("subjects.form.expiresAt"), fmtDate(s.expiresAt, locale)],
    [t("common.created"), fmtDateTime(s.createdAt, locale)],
    [
      t("common.updated"),
      `${fmtDateTime(s.updatedAt, locale)} · ${t("common.revision", { number: s.rev })}`,
    ],
  ];

  return (
    <div className="p-6">
      <PageHeader
        title={s.displayName}
        description={`${enumLabel(s.kind, locale)} · #${s.localNo} · ${s.id}`}
        actions={
          <>
            <Pill kind="subject" value={s.status} />
            <KycBadge status={s.kycStatus} overridden={s.kycOverridden} />
            <Pill kind="risk" value={s.risk} />
            <ExportMenu
              scope={{ subjectId: id }}
              onDossier={mayReadEvidence ? () => setDossier(true) : undefined}
            />
            {!seed ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEdit(true)}
                >
                  {t("common.edit")}
                </Button>
                {!s.deletedAt &&
                (!workspace || workspace.profile.role === "owner") ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setClosing(true)}
                  >
                    {t("subjects.closeSubject")}
                  </Button>
                ) : null}
              </>
            ) : null}
          </>
        }
      />
      <OpenCases subjectId={id} />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList data-tour="subject-tabs">
          <TabsTrigger value="overview">
            {t("subjects.tab.overview")}
          </TabsTrigger>
          <TabsTrigger value="files">
            {t("subjects.tab.files")}{" "}
            <span className="num text-muted-foreground ml-1">
              {files?.length ?? s.fileCount}
            </span>
          </TabsTrigger>
          <TabsTrigger value="wallets">
            {t("subjects.tab.wallets")}{" "}
            <span className="num text-muted-foreground ml-1">
              {data.wallets.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="transactions">
            {t("subjects.tab.transactions")}{" "}
            <span className="num text-muted-foreground ml-1">
              {data.transactions.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="risk">{t("risk.title")}</TabsTrigger>
          <TabsTrigger value="notes">{t("subjects.tab.notes")}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <KycPanel subject={s} />
          <dl className="border-border bg-card grid grid-cols-[200px_1fr] gap-x-4 gap-y-1.5 rounded-md border p-4 text-sm">
            {overviewRows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd
                  className={`selectable ${k === t("subjects.form.docNumber") || k === t("subjects.form.taxId") ? "mono" : ""}`}
                >
                  {v || "—"}
                </dd>
              </div>
            ))}
          </dl>
          <OtherFields
            entries={otherFields(
              s as unknown as Record<string, unknown>,
              KNOWN_SUBJECT_KEYS,
            )}
          />
        </TabsContent>

        <TabsContent value="files" className="mt-4 space-y-3">
          {!seed ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                // Sandboxed renderers have no File.path; the preload resolves it via webUtils.
                const paths = Array.from(e.dataTransfer.files)
                  .map((f) => {
                    try {
                      return window.casp?.pathForFile(f) ?? null;
                    } catch {
                      return null;
                    }
                  })
                  .filter((p): p is string => Boolean(p));
                if (!workspace && paths.length) void attachPaths(paths);
                else
                  void call("host.pickFiles", {
                    multiple: true,
                    title: t("dialog.attach"),
                  }).then((r) => attachPaths(r.paths));
              }}
              className={`border-border flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed px-4 py-4 text-sm transition-colors ${dragOver ? "bg-accent/50" : "bg-card"}`}
            >
              <div className="flex items-center gap-2">
                <Paperclip
                  className="text-muted-foreground size-4"
                  aria-hidden
                />
                <span>{t("subjects.files.drop")}</span>
                <Button
                  variant="link"
                  size="sm"
                  className="px-0"
                  onClick={() =>
                    void call("host.pickFiles", {
                      multiple: true,
                      title: t("dialog.attach"),
                    }).then((r) => attachPaths(r.paths))
                  }
                >
                  {t("subjects.files.pick")}
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-xs">
                  {t("subjects.files.kind")}
                </span>
                <EnumSelect
                  value={fileKind}
                  values={
                    [
                      "id_front",
                      "id_back",
                      "selfie",
                      "address",
                      "sof",
                      "contract",
                      "other",
                    ] as const
                  }
                  onChange={(v) => v && setFileKind(v)}
                  locale={locale}
                />
              </div>
            </div>
          ) : null}
          <ErrorBanner failure={fileFailure} />
          {files && files.length > 0 ? (
            <ul className="border-border bg-card divide-y rounded-md border">
              {files.map((f) => (
                <li
                  key={f.id}
                  className="flex items-center gap-3 px-4 py-2 text-sm"
                >
                  <FileText
                    className="text-muted-foreground size-4"
                    aria-hidden
                  />
                  <button
                    type="button"
                    className="flex-1 truncate text-left font-medium enabled:hover:underline"
                    disabled={!mayReadEvidence}
                    onClick={() =>
                      void call("subject.files.path", {
                        subjectId: id,
                        fileId: f.id,
                      }).then((r) => call("host.openPath", { path: r.path }))
                    }
                  >
                    {f.name}
                  </button>
                  <span className="text-muted-foreground text-xs">
                    {enumLabel(f.kind, locale)}
                  </span>
                  <span className="num text-muted-foreground text-xs">
                    {t("common.fileSizeKB", {
                      size: (f.size / 1024).toLocaleString(locale, {
                        minimumFractionDigits: 1,
                        maximumFractionDigits: 1,
                      }),
                    })}
                  </span>
                  <span
                    className="mono text-muted-foreground hidden text-xs lg:inline"
                    title={f.sha256}
                  >
                    {f.sha256.slice(0, 12)}…
                  </span>
                  <span className="text-muted-foreground num text-xs">
                    {fmtDateTime(f.addedAt, locale)}
                  </span>
                  {!seed && mayReadEvidence ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7"
                      aria-label={t("common.remove")}
                      onClick={() =>
                        void call("subject.files.remove", {
                          subjectId: id,
                          fileId: f.id,
                        }).then(reload)
                      }
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={FileText} title={t("subjects.files.empty")} />
          )}
        </TabsContent>

        <TabsContent value="wallets" className="mt-4">
          <SectionTitle
            actions={
              <span className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  data-tour="attach-wallet"
                  onClick={() =>
                    setAttach({ kind: "walletToSubject", subjectId: id })
                  }
                >
                  <Link2 aria-hidden /> {t("subjects.wallets.attach")}
                </Button>
                <Button size="sm" onClick={() => setNewWallet(true)}>
                  <Plus aria-hidden /> {t("wallets.new")}
                </Button>
              </span>
            }
          >
            {t("subjects.tab.wallets")}
          </SectionTitle>
          {data.wallets.length ? (
            <ul className="border-border bg-card divide-y rounded-md border">
              {data.wallets.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center gap-3 px-4 py-2 text-sm"
                >
                  <LocalNo n={w.localNo} />
                  <button
                    type="button"
                    className="font-medium hover:underline"
                    onClick={() => navigate(`/wallets/${w.id}`)}
                  >
                    {w.label || enumLabel(w.chain, locale)}
                  </button>
                  <Address value={w.address} />
                  <span className="text-muted-foreground text-xs">
                    {enumLabel(w.link.role, locale)}
                  </span>
                  {w.link.shared ? (
                    <span className="text-warning-text text-xs">
                      {t("wallets.shared")}
                    </span>
                  ) : null}
                  <span className="flex-1" />
                  <span className="num text-muted-foreground text-xs">
                    {t("subjects.transactionCount", { count: w.txCount })}
                  </span>
                  {!w.link.seed ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        void call("link.subjectWallet.remove", {
                          subjectId: id,
                          walletId: w.id,
                        }).then(reload)
                      }
                    >
                      {t("common.detach")}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title={t("subjects.wallets.empty")}
              action={
                <Button size="sm" onClick={() => setNewWallet(true)}>
                  <Plus aria-hidden /> {t("wallets.new")}
                </Button>
              }
            />
          )}
        </TabsContent>

        <TabsContent value="transactions" className="mt-4">
          <div className="border-border bg-card rounded-md border">
            <DataTable
              rows={data.transactions}
              rowKey={(x) => x.id}
              onOpen={(x) => navigate(`/transactions/${x.id}`)}
              empty={<EmptyState title={t("tx.empty")} />}
              columns={[
                {
                  key: "no",
                  header: "#",
                  width: "56px",
                  cell: (x) => <LocalNo n={x.localNo} />,
                },
                {
                  key: "booked",
                  header: t("tx.col.booked"),
                  cell: (x) => (
                    <span className="num">
                      {fmtDateTime(x.bookedAt, locale)}
                    </span>
                  ),
                },
                {
                  key: "status",
                  header: t("common.status"),
                  cell: (x) => <Pill kind="tx" value={x.status} />,
                },
                {
                  key: "dir",
                  header: t("tx.col.direction"),
                  cell: (x) => enumLabel(x.direction, locale),
                },
                {
                  key: "asset",
                  header: t("tx.col.asset"),
                  cell: (x) => <span className="mono">{x.asset}</span>,
                },
                {
                  key: "qty",
                  header: t("tx.col.qty"),
                  align: "right",
                  cell: (x) => <Money value={x.qty} />,
                },
                {
                  key: "notional",
                  header: t("tx.col.notional"),
                  align: "right",
                  cell: (x) => (
                    <Money value={x.notionalQuote} ccy={x.quoteCcy} />
                  ),
                },
              ]}
            />
          </div>
        </TabsContent>

        <TabsContent value="risk" className="mt-4">
          <RiskAssessments
            targetKind="subject"
            targetId={id}
            currentLevel={s.risk}
            readOnly={seed || Boolean(s.deletedAt)}
            onChanged={reload}
          />
        </TabsContent>

        <TabsContent value="notes" className="mt-4">
          <NotesEditor id={id} seed={seed} />
        </TabsContent>
      </Tabs>

      <DossierDialog
        open={dossier}
        onOpenChange={setDossier}
        subjectId={id}
        readOnly={seed || Boolean(s.deletedAt)}
      />
      <AttachModal
        mode={attach}
        onClose={() => setAttach(null)}
        onDone={reload}
      />
      <WalletFormDialog
        open={newWallet}
        onOpenChange={setNewWallet}
        subject={{ id, name: s.displayName }}
        onSaved={reload}
      />
      <SubjectFormDialog
        open={edit}
        onOpenChange={setEdit}
        existing={s}
        onSaved={() => reload()}
      />
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title={t("subjects.closeSubject")}
        body={t("subjects.closeConfirm")}
        destructive
        onConfirm={async () => {
          await call("subject.delete", { id });
          reload();
        }}
      />
    </div>
  );
}

const KNOWN_SUBJECT_KEYS = new Set([
  "id",
  "schemaVersion",
  "localNo",
  "kind",
  "status",
  "risk",
  "residency",
  "kycLevel",
  "kycStatus",
  "currentApplicantId",
  "kycOverridden",
  "verifiedAt",
  "expiresAt",
  "displayName",
  "legalName",
  "firstName",
  "lastName",
  "patronymic",
  "dob",
  "nationality",
  "docType",
  "docNumber",
  "docCountry",
  "docExpires",
  "email",
  "phone",
  "address",
  "taxId",
  "registrationNumber",
  "notesTitle",
  "seed",
  "deletedAt",
  "createdAt",
  "updatedAt",
  "updatedBy",
  "rev",
  "extras",
  "walletCount",
  "txCount",
  "fileCount",
  "openCaseCount",
]);
