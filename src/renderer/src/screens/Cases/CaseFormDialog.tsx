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

type CaseForm = Partial<
  Pick<CaseRecordMeta, "title" | "kind" | "status" | "subjectId" | "walletId">
>;

export function CaseFormDialog({
  open,
  onOpenChange,
  existing,
  onSaved,
  preset,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing?: CaseRecordMeta;
  onSaved: (c: CaseRecordMeta) => void;
  preset?: CaseForm;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [dirty, setDirty] = useState(false);
  const [busy, startTransition] = useTransition();
  const [f, setF] = useState<CaseForm & { rev?: number }>({});
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const { data: subjects } = useOp(() => call("subject.list", {}), []);
  const { data: wallets } = useOp(() => call("wallet.list", {}), []);
  useEffect(() => {
    if (!open) {
      setDirty(false);
      return;
    }
    if (!dirty) {
      setFailure(null);
      setF(
        existing
          ? { ...existing }
          : {
              kind: "manual",
              status: "open",
              title: "",
              subjectId: null,
              walletId: null,
              ...preset,
            },
      );
    }
  }, [open, dirty, existing, preset]);
  const set = <K extends keyof CaseForm>(k: K, v: CaseForm[K]) => {
    setDirty(true);
    setF((s) => ({ ...s, [k]: v }));
  };
  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {existing ? existing.title : t("cases.new")}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setFailure(null);
              try {
                const rec = await call("case.upsert", {
                  case: { ...f, id: existing?.id },
                  expectedRevision: f.rev,
                });
                onOpenChange(false);
                onSaved(rec.meta);
              } catch (err) {
                setFailure(failureOf(err));
              }
            });
          }}
        >
          {dirty && existing && existing.rev !== f.rev ? (
            <ErrorBanner message={t("workspace.recordConflict")} />
          ) : (
            <ErrorBanner failure={failure} />
          )}
          <Field label={t("cases.form.title")} htmlFor="cf-title">
            <Input
              id="cf-title"
              value={f.title ?? ""}
              onChange={(e) => set("title", e.target.value)}
              required
              autoFocus
              className="h-8"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("cases.form.kind")} htmlFor="cf-kind">
              <EnumSelect
                id="cf-kind"
                value={f.kind ?? "manual"}
                values={CASE_KINDS}
                onChange={(v) => v && set("kind", v)}
                locale={locale}
              />
            </Field>
            <Field label={t("cases.form.status")} htmlFor="cf-status">
              <EnumSelect
                id="cf-status"
                value={f.status ?? "open"}
                values={CASE_STATUSES}
                onChange={(v) => v && set("status", v)}
                locale={locale}
              />
            </Field>
            <Field label={t("cases.form.subject")} htmlFor="cf-subject">
              <SelectField
                id="cf-subject"
                value={f.subjectId ?? ""}
                onValueChange={(value) => set("subjectId", value || null)}
                className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
              >
                <SelectOption value="">—</SelectOption>
                {(subjects ?? []).map((s) => (
                  <SelectOption key={s.id} value={s.id}>
                    #{s.localNo} · {s.displayName}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
            <Field label={t("cases.form.wallet")} htmlFor="cf-wallet">
              <SelectField
                id="cf-wallet"
                value={f.walletId ?? ""}
                onValueChange={(value) => set("walletId", value || null)}
                className="border-input bg-background mono h-8 w-full rounded-md border px-2 text-sm"
              >
                <SelectOption value="">—</SelectOption>
                {(wallets ?? []).map((w) => (
                  <SelectOption key={w.id} value={w.id}>
                    #{w.localNo} · {w.label || w.address.slice(0, 16)}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
          </div>
          <DialogFooter>
            <RecordDialogCancel />
            <Button type="submit" disabled={busy}>
              {busy
                ? t("common.loading")
                : existing
                  ? t("common.save")
                  : t("cases.new")}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
