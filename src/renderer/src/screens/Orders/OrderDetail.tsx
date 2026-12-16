import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { OrderStatus } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { ArrowRight, CircleDot } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Input } from "../../components/controls";
import {
  ConfirmDialog,
  ErrorBanner,
  Field,
  Money,
  Pill,
  SectionTitle,
  failureOf,
  useLocale,
} from "../../components/bits";
import { call, failureMessage } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { enumLabel } from "../../i18n";

/** One client order: terms, progress, the steps so far, and the next step. */
export function OrderDetail({ id }: { id: string }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { navigate } = useRouter();
  const { data, error, reload } = useOp(() => call("order.get", { id }), [id]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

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
  const o = data.meta;
  const s = data.summary;
  const open = o.status !== "fulfilled" && o.status !== "cancelled";

  async function move(status: OrderStatus, note = "") {
    setActionError(null);
    try {
      await call("order.transition", { id, status, note });
      reload();
    } catch (err) {
      const f = failureOf(err);
      setActionError(f ? failureMessage(f, locale) : String(err));
    }
  }
  const txLink = (txId: string) => (
    <button
      key={txId}
      type="button"
      className="mono text-primary text-xs hover:underline"
      title={txId}
      onClick={() => navigate(`/transactions/${txId}`)}
    >
      {`${txId.slice(0, 9)}…${txId.slice(-4)}`}
    </button>
  );

  const rows: [string, React.ReactNode][] = [
    [
      t("orders.col.user"),
      <button
        key="u"
        type="button"
        className="font-medium hover:underline"
        onClick={() => navigate(`/subjects/${o.subjectId}`)}
      >
        {s.subjectName ?? o.subjectId}
      </button>,
    ],
    [
      t("orders.col.order"),
      <span key="o" className="mono">
        {enumLabel(o.side, locale)} {o.qty} {o.asset}
        {o.network ? ` · ${o.network}` : ""}
      </span>,
    ],
    [
      t("orders.form.quotedRate"),
      <Money key="r" value={o.quotedRate} ccy={o.quoteCcy} />,
    ],
    [
      t("orders.detail.cbaRate"),
      o.calcRateNum ? (
        <span key="c" className="num">
          {o.calcRateNum} AMD · {fmtDate(o.calcRateDate, locale)}
        </span>
      ) : (
        "—"
      ),
    ],
    [t("orders.col.due"), o.dueAt ? fmtDate(o.dueAt, locale) : "—"],
    [
      t("orders.col.sourced"),
      t("orders.detail.progress", {
        sourced: s.sourcedQty,
        qty: o.qty,
        asset: o.asset,
      }),
    ],
  ];

  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title={`#${o.localNo} · ${enumLabel(o.side, locale)} ${o.qty} ${o.asset}`}
        description={o.id}
        actions={<Pill kind="order" value={o.status} />}
      />
      {open ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {o.status === "requested" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void move("quoted")}
            >
              {t("orders.action.quoted")}
            </Button>
          ) : null}
          {o.status === "requested" || o.status === "quoted" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void move("funded")}
            >
              {t("orders.action.funded")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              navigate(`/transactions/new?order=${id}&orderRole=sourcing`)
            }
          >
            {t("orders.action.source")}
          </Button>
          <Button
            size="sm"
            onClick={() =>
              navigate(
                `/transactions/new?order=${id}&orderRole=fulfil&subject=${o.subjectId}`,
              )
            }
          >
            {t("orders.action.deliver")} <ArrowRight aria-hidden />
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setCancelOpen(true)}>
            {t("orders.action.cancel")}
          </Button>
        </div>
      ) : null}
      <ErrorBanner message={actionError} className="mb-3" />
      <section>
        <SectionTitle>{t("orders.detail.terms")}</SectionTitle>
        <dl className="border-border bg-card grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-md border p-4 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-6">
        <SectionTitle>{t("orders.detail.linked")}</SectionTitle>
        <dl className="border-border bg-card grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-md border p-4 text-sm">
          <dt className="text-muted-foreground">
            {t("orders.detail.sourcing")}
          </dt>
          <dd className="flex flex-col items-start gap-1">
            {o.sourcingTxIds.length ? o.sourcingTxIds.map(txLink) : "—"}
          </dd>
          <dt className="text-muted-foreground">
            {t("orders.detail.fulfilment")}
          </dt>
          <dd>{o.fulfilmentTxId ? txLink(o.fulfilmentTxId) : "—"}</dd>
        </dl>
      </section>

      <section className="mt-6">
        <SectionTitle>{t("orders.detail.timeline")}</SectionTitle>
        <ol className="border-border space-y-3 border-l pl-4">
          {o.events.map((e, i) => (
            <li key={i} className="relative">
              <CircleDot
                className="text-muted-foreground bg-background absolute top-0.5 -left-[23px] size-3.5"
                aria-hidden
              />
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Pill kind="order" value={e.status} />
                <span className="text-muted-foreground num text-xs">
                  {fmtDateTime(e.at, locale)} · {e.by}
                </span>
                {e.txId ? txLink(e.txId) : null}
              </div>
              {e.note ? (
                <p className="selectable mt-1 text-sm">{e.note}</p>
              ) : null}
            </li>
          ))}
        </ol>
      </section>

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t("orders.cancelTitle")}
        body={t("orders.cancelBody")}
        destructive
        confirmLabel={t("orders.action.cancel")}
        onConfirm={() => move("cancelled", reason)}
      >
        <Field label={t("common.reason")} htmlFor="order-cancel-reason">
          <Input
            id="order-cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-8"
            autoFocus
          />
        </Field>
      </ConfirmDialog>
    </div>
  );
}
