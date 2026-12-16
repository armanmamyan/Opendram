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

export function CaseDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { navigate } = useRouter();
  const { data, error, reload } = useOp(() => call("case.get", { id }), [id]);
  const [edit, setEdit] = useState(false);
  const [body, setBody] = useState<string | null>(null);
  useEffect(() => setBody(null), [id]);
  useNavigationGuard(body !== null && body !== data?.body);
  if (error)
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
  const c = data.meta;
  const value = body ?? data.body;
  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title={c.title}
        description={`#${c.localNo} · ${enumLabel(c.kind, locale)} · ${fmtDateTime(c.openedAt, locale)}`}
        actions={
          <>
            <Pill kind="case" value={c.status} />
            {!c.seed ? (
              <Button variant="outline" size="sm" onClick={() => setEdit(true)}>
                {t("common.edit")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="border-border bg-card mb-4 grid grid-cols-2 gap-3 rounded-md border p-4 text-sm">
        <div>
          <p className="text-muted-foreground text-xs">
            {t("cases.form.subject")}
          </p>
          {c.subjectId ? (
            <button
              type="button"
              className="font-medium hover:underline"
              onClick={() => navigate(`/subjects/${c.subjectId}`)}
            >
              {data.summary.subjectName}
            </button>
          ) : (
            "—"
          )}
        </div>
        <div>
          <p className="text-muted-foreground text-xs">
            {t("cases.form.wallet")}
          </p>
          {c.walletId ? (
            <button
              type="button"
              className="mono hover:underline text-nowrap text-ellipsis w-[200px] overflow-hidden"
              onClick={() => navigate(`/wallets/${c.walletId}`)}
            >
              {data.summary.walletLabel}
            </button>
          ) : (
            "—"
          )}
        </div>
      </div>
      <Textarea
        value={value}
        onChange={(e) => setBody(e.target.value)}
        readOnly={c.seed}
        className="notes min-h-[260px]"
      />
      {!c.seed ? (
        <div className="mt-2 flex justify-end">
          <Button
            size="sm"
            disabled={body === null || body === data.body}
            onClick={async () => {
              await call("case.upsert", {
                case: { id, title: c.title, body: value },
                expectedRevision: c.rev,
              });
              setBody(null);
              reload();
            }}
          >
            {t("common.save")}
          </Button>
        </div>
      ) : null}
      <CaseFormDialog
        open={edit}
        onOpenChange={setEdit}
        existing={c}
        onSaved={reload}
      />
    </div>
  );
}
