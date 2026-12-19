import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../components/PageHeader";
import { RecordNotes } from "../../components/RecordNotes";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { ErrorBanner, Pill, useLocale } from "../../components/bits";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { CaseFormDialog } from "./CaseFormDialog";

export function CaseDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { navigate } = useRouter();
  const { data, error, reload } = useOp(() => call("case.get", { id }), [id]);
  const [edit, setEdit] = useState(false);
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
  const c = data.meta;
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
      <div
        className={`border-border bg-card mb-4 grid gap-3 rounded-md border p-4 text-sm ${c.txId ? "grid-cols-3" : "grid-cols-2"}`}
      >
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
        {c.txId ? (
          <div>
            <p className="text-muted-foreground text-xs">
              {t("cases.form.tx")}
            </p>
            <button
              type="button"
              className="num font-medium hover:underline"
              onClick={() => navigate(`/transactions/${c.txId}`)}
            >
              #{data.summary.txLocalNo ?? "—"}
            </button>
          </div>
        ) : null}
      </div>
      {error && <ErrorBanner message={error} />}
      <RecordNotes
        key={id}
        body={data.body}
        revision={c.rev}
        readOnly={c.seed}
        reload={reload}
        save={(body, expectedRevision) =>
          call("case.upsert", {
            case: { id, title: c.title, body },
            expectedRevision,
          })
        }
      />
      <CaseFormDialog
        open={edit}
        onOpenChange={setEdit}
        existing={c}
        onSaved={reload}
      />
    </div>
  );
}
