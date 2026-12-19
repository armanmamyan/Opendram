import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { KytEntry } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { LoaderCircle, Pencil, Plus, ShieldAlert, Undo2 } from "lucide-react";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Pill,
  SectionTitle,
  useLocale,
  type Column,
} from "../../components/bits";
import {
  sumsubErrorText,
  sumsubActive,
  useKycConfig,
} from "../../components/kyc";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { KytFactorDialog, type KytDialogMode } from "./KytFactorDialog";

/** Per-transaction KYT risk factors: Sumsub batch + manual rows, with history. */
export function RiskFactors({
  txId,
  readOnly,
}: {
  txId: string;
  readOnly: boolean;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { data: cfg } = useKycConfig();
  const { data: view, reload } = useOp(
    () => call("kyt.list", { txId }),
    [txId],
  );
  const [dialog, setDialog] = useState<KytDialogMode | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const connected = sumsubActive(cfg);

  async function checkSumsub() {
    setChecking(true);
    setError(null);
    try {
      const out = await call("kyc.sumsub.kyt", { txId });
      if (!out.ok) setError(sumsubErrorText(t, out));
      reload();
    } finally {
      setChecking(false);
    }
  }

  const superseded = new Set(
    (view?.history ?? []).flatMap((e) =>
      e.supersedesId ? [e.supersedesId] : [],
    ),
  );
  const columns: Column<KytEntry>[] = [
    {
      key: "severity",
      header: t("kyt.severity"),
      width: "96px",
      cell: (r) => <Pill kind="kyt" value={r.severity} />,
    },
    {
      key: "factor",
      header: t("kyt.factor"),
      cell: (r) => (
        <span className="block min-w-0">
          <span className="block truncate font-medium">{r.factor}</span>
          <span className="text-muted-foreground block truncate text-xs">
            {enumLabel(r.source, locale)} · {fmtDateTime(r.at, locale)}
            {r.note ? ` · ${r.note}` : ""}
          </span>
        </span>
      ),
    },
    {
      key: "category",
      header: t("kyt.category"),
      width: "96px",
      cell: (r) => (
        <span className="text-muted-foreground text-xs">
          {enumLabel(r.category, locale)}
        </span>
      ),
    },
    {
      key: "score",
      header: t("kyt.score"),
      align: "right",
      width: "64px",
      cell: (r) => <span className="num">{r.score ?? "—"}</span>,
    },
    {
      key: "decision",
      header: t("kyt.decision"),
      width: "88px",
      cell: (r) => (r.decision ? enumLabel(r.decision, locale) : "—"),
    },
    ...(readOnly
      ? []
      : [
          {
            key: "actions",
            header: "",
            width: "76px",
            cell: (r: KytEntry) => (
              <span className="flex justify-end">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("kyt.override")}
                  title={t("kyt.override")}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialog({ kind: "override", row: r });
                  }}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("kyt.withdraw")}
                  title={t("kyt.withdraw")}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDialog({ kind: "withdraw", row: r });
                  }}
                >
                  <Undo2 aria-hidden />
                </Button>
              </span>
            ),
          },
        ]),
  ];

  return (
    <section className="mt-6" data-tour="tx-kyt">
      <SectionTitle
        actions={
          readOnly ? null : (
            <span className="flex gap-2">
              {connected ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={checking}
                  onClick={() => void checkSumsub()}
                >
                  {checking ? (
                    <LoaderCircle
                      aria-hidden
                      className="motion-safe:animate-spin"
                    />
                  ) : (
                    <ShieldAlert aria-hidden />
                  )}
                  {view?.lastSumsubAt ? t("kyt.sumsubAgain") : t("kyt.sumsub")}
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDialog({ kind: "add" })}
              >
                <Plus aria-hidden /> {t("kyt.add")}
              </Button>
            </span>
          )
        }
      >
        {t("kyt.title")}
        {view?.highest ? (
          <span className="ml-2 normal-case">
            <Pill kind="kyt" value={view.highest} />
          </span>
        ) : null}
      </SectionTitle>
      <p className="text-muted-foreground mb-2 text-xs">
        {t("kyt.hint")}
        {view?.lastSumsubAt
          ? ` ${t("kyt.lastChecked", { when: fmtDateTime(view.lastSumsubAt, locale) })}`
          : ""}
      </p>
      <ErrorBanner message={error} className="mb-2" />
      <div className="border-border bg-card rounded-md border">
        <DataTable
          rows={view?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          loading={!view}
          empty={<EmptyState icon={ShieldAlert} title={t("kyt.empty")} />}
        />
      </div>
      {view && view.history.length > view.rows.length ? (
        <details className="mt-2 text-xs">
          <summary className="text-muted-foreground cursor-pointer">
            {t("kyt.history", { count: view.history.length })}
          </summary>
          <ol className="mt-2 space-y-1">
            {view.history.map((e) => (
              <li
                key={e.id}
                className="text-muted-foreground flex flex-wrap gap-x-2"
              >
                <span className="num">{fmtDateTime(e.at, locale)}</span>
                <span className="text-foreground">{e.factor}</span>
                <span>{enumLabel(e.severity, locale)}</span>
                <span>· {enumLabel(e.source, locale)}</span>
                <span>· {e.actor}</span>
                {e.removed ? <span>· {t("kyt.withdrawn")}</span> : null}
                {superseded.has(e.id) ? (
                  <span>· {t("kyt.superseded")}</span>
                ) : null}
                {e.note ? <span className="italic">“{e.note}”</span> : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      <KytFactorDialog
        txId={txId}
        mode={dialog}
        onClose={() => setDialog(null)}
        onSaved={() => reload()}
      />
    </section>
  );
}
