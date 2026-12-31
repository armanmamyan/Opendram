import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { OrderListItem } from "@apollo/engine";
import type { OrderStatus } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { CircleDot } from "lucide-react";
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
import { packReferenceQuoteCcy } from "@apollo/engine/schema";
import { useApp, useOp } from "../../lib/store";
import { useRefRateText } from "../../lib/useRefRateText";
import { useRouter } from "../../lib/router";
import { fmtDate, fmtDateTime } from "../../lib/format";
import { OrderStage } from "./OrderStage";
import { OrderCheck } from "./OrderCheck";
import { nextAction } from "./queue";
import { orderHeadline, sideLabel } from "./rows";
import { OrderAgreedRows } from "./OrderAgreedRows";
import { MovementSettleDialog } from "./MovementSettleDialog";
import { enumLabel } from "../../i18n";

/** One client order: terms, progress, the steps so far, and the next step. */
export function OrderDetail({
  id,
  name,
  me,
  refresh,
}: {
  id: string;
  name: (id?: string) => string;
  me?: string;
  refresh: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { navigate, route, setQuery } = useRouter();
  const [rate, setRate] = useState<string | null>(null);
  const dialog = route.query.get("open");
  const { data, error, reload } = useOp(() => call("order.get", { id }), [id]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [settling, setSettling] = useState<
    OrderListItem["movements"][number] | null
  >(null);
  const [rowRates, setRowRates] = useState<Record<string, string>>({});
  const { workspace, pack } = useApp();
  const refCcy = pack ? packReferenceQuoteCcy(pack) : "";
  const rateText = useRefRateText();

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
      await call("order.transition", {
        id,
        status,
        note,
        fulfilmentTxId: status === "fulfilled" ? s.txId : null,
      });
      reload();
      refresh();
    } catch (err) {
      const f = failureOf(err);
      setActionError(f ? failureMessage(f, locale) : String(err));
      throw err;
    }
  }
  const [label, target] = nextAction(s);
  const allowPayment =
    open && !s.standalone && !s.payment && ["new", "payment"].includes(s.stage);
  const allowQuote = allowPayment && o.status === "requested" && !s.txId;
  const movementsOpen = s.stage === "ready" && s.openMovements > 0;
  const allowSettlement =
    s.stage === "ready" && !s.standalone && !movementsOpen;
  const canSettleMovements =
    !!s.txId && s.movements.length > 0 && !o.seed && !workspace?.offline;
  // Several rows (or services) are quoted one by one.
  const quoteRows =
    s.terms.explicit && (s.rowCount > 1 || o.side === "consultancy");
  const rateKey = (side: string, index: number) => `${side}:${index}`;
  const { primary, more } = orderHeadline(s);
  const headline = `${primary}${more ? " " + t("orders.rows.more", { n: more }) : ""}`;
  const progress = s.settlementProgress
    ? t("orders.settlement.progress", {
        settled: s.settlementProgress.settled,
        total: s.settlementProgress.total,
      })
    : null;
  async function saveQuote() {
    if (!quoteRows) {
      await call("order.update", {
        id,
        quotedRate: (rate ?? o.quotedRate ?? "").trim(),
      });
      return;
    }
    const value = (side: string, index: number, current: string | null) =>
      (rowRates[rateKey(side, index)] ?? current ?? "").trim() || null;
    const rows = (side: "gives" | "receives") =>
      s.terms[side].map((r) => ({
        asset: r.asset,
        network: r.network,
        qty: r.qty,
        quotedRate: value(side, r.index, r.quotedRate),
      }));
    await call(
      "order.update",
      o.side === "consultancy"
        ? {
            id,
            services: s.terms.services.map((svc) => ({
              name: svc.name,
              price: value("services", svc.index, svc.price),
            })),
          }
        : {
            id,
            ...(s.terms.gives.length ? { gives: rows("gives") } : {}),
            ...(s.terms.receives.length ? { receives: rows("receives") } : {}),
          },
    );
  }
  const closeDialog = (v: boolean) => {
    if (!v) {
      setRate(null);
      setRowRates({});
      setQuery({ open: null }, { replace: true });
    }
  };
  async function take() {
    if (!me) return;
    try {
      const saved = await call("order.assign", { id, operatorId: me });
      refresh();
      if (s.standalone) navigate("/orders/" + saved.meta.id, { replace: true });
      else reload();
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
    [t("workspace.role.operator"), name(o.operatorId)],
    [t("orders.opened"), fmtDateTime(o.openedAt, locale)],
    [
      t("orders.risk"),
      s.risk ? (
        <button
          key="risk"
          type="button"
          onClick={() => navigate("/subjects/" + o.subjectId + "?tab=risk")}
        >
          <Pill kind="risk" value={s.risk} />
        </button>
      ) : (
        "—"
      ),
    ],
    ...(["kyc", "kyt", "payment", "settlement"] as const).map(
      (kind): [string, React.ReactNode] => [
        kind === "payment"
          ? t("orders.payment")
          : kind === "settlement"
            ? t("tx.col.settlement")
            : kind === "kyc"
              ? t("orders.detail.kycNow")
              : kind.toUpperCase(),
        <span key={kind} className="inline-flex items-center gap-1">
          <OrderCheck order={s} kind={kind} />
          {kind === "payment"
            ? s.payment
              ? enumLabel("funded", locale)
              : s.closedAt || s.standalone
                ? "—"
                : enumLabel("pending", locale)
            : kind === "kyt" && !s.kytApplies && !s.kyt
              ? t("orders.detail.noKyt")
              : kind === "settlement" && s.settlement === "partial"
                ? t("orders.settlement.partial")
                : enumLabel(s[kind] ?? "—", locale)}
          {kind === "settlement" && progress ? (
            <span className="text-muted-foreground text-xs">· {progress}</span>
          ) : null}
        </span>,
      ],
    ),
    ...(s.kycAtPosting
      ? [
          [
            t("orders.detail.kycPosted"),
            <span key="kp">
              {enumLabel(s.kycAtPosting.status, locale)} ·{" "}
              {enumLabel(s.kycAtPosting.level, locale)}
              {s.kycAtPosting.overridden
                ? ` · ${enumLabel("overridden", locale)}`
                : ""}
              <span className="text-muted-foreground num text-xs">
                {" "}
                · {fmtDateTime(s.kycAtPosting.postedAt, locale)}
              </span>
            </span>,
          ] as [string, React.ReactNode],
        ]
      : []),
    [
      t("orders.col.order"),
      <span key="o" className="mono">
        {sideLabel(o.side, locale, t)} {headline}
        {!more && o.network ? ` · ${enumLabel(o.network, locale)}` : ""}
      </span>,
    ],
    ...(s.rowCount <= 1 && o.side !== "consultancy"
      ? [
          [
            t("orders.form.quotedRate"),
            <Money key="r" value={o.quotedRate} ccy={o.quoteCcy} />,
          ] as [string, React.ReactNode],
        ]
      : [
          [
            t("tx.form.amount"),
            <Money key="r" value={s.quoteTotal} ccy={o.quoteCcy} />,
          ] as [string, React.ReactNode],
        ]),
    [
      rateText("orders.detail.cbaRate"),
      o.calcRateNum ? (
        <span key="c" className="num">
          {o.calcRateNum} {refCcy} · {fmtDate(o.calcRateDate, locale)}
        </span>
      ) : (
        "—"
      ),
    ],
    [t("orders.col.due"), o.dueAt ? fmtDate(o.dueAt, locale) : "—"],
    [
      t("orders.col.sourced"),
      s.sourcing.length ? (
        <span key="src" className="flex flex-col gap-0.5">
          {s.sourcing.map((l) => (
            <span
              key={l.asset}
              className={
                "num " + (l.covered ? "" : "text-amber-700 dark:text-amber-400")
              }
            >
              {t("orders.detail.coverage", {
                sourced: l.sourced,
                qty: l.required,
                asset: l.asset,
              })}
            </span>
          ))}
        </span>
      ) : (
        "—"
      ),
    ],
  ];

  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title={`${s.standalone ? "TX " : ""}#${o.localNo} · ${sideLabel(o.side, locale, t)} ${headline}`}
        description={s.subjectName}
        actions={<OrderStage stage={s.stage} />}
      />
      {s.cases.map((c) => (
        <button
          key={c.id}
          className="mb-3 block text-sm font-medium text-amber-700 hover:underline dark:text-amber-400"
          onClick={() => navigate("/cases/" + c.id)}
        >
          #{c.localNo} · {c.title}
        </button>
      ))}
      {s.stage === "review" && !s.cases.length && (
        <p className="text-muted-foreground mb-3 text-sm">
          {t("orders.reviewHint")}
        </p>
      )}
      <div className="mb-4 flex flex-wrap gap-2">
        {target !== "/orders/" + id && !s.cases.length && (
          <Button size="sm" onClick={() => navigate(target)}>
            {t(label)}
          </Button>
        )}
        {open && !o.operatorId && me && !o.seed && (
          <Button size="sm" variant="outline" onClick={() => void take()}>
            {t("orders.assign")}
          </Button>
        )}
        {allowQuote && s.stage !== "new" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setQuery({ open: "quote" })}
          >
            {t("orders.quote")}
          </Button>
        )}
        {allowPayment && s.stage !== "payment" && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setQuery({ open: "paid" })}
          >
            {t("orders.paid")}
          </Button>
        )}
        {open &&
          !s.txId &&
          s.payment &&
          s.stage === "processing" &&
          (o.side === "buy" || s.terms.receives.length > 0) &&
          !s.draftId &&
          !o.sourcingTxIds.length && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                navigate(
                  "/transactions/new?order=" + id + "&orderRole=sourcing",
                )
              }
            >
              {t("orders.action.source")}
            </Button>
          )}
        {open && !s.standalone && (!s.txId || s.settlement === "failed") && (
          <Button size="sm" variant="ghost" onClick={() => setCancelOpen(true)}>
            {t("orders.action.cancel")}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={dialog === "quote" && allowQuote}
        onOpenChange={closeDialog}
        title={t("orders.quote")}
        onConfirm={async () => {
          await saveQuote();
          await move("quoted");
        }}
      >
        {quoteRows ? (
          <div className="space-y-2">
            {[
              ...(["gives", "receives"] as const).flatMap((side) =>
                s.terms[side].map((r) => ({
                  key: rateKey(side, r.index),
                  label: `${t(`orders.rows.${side}`)} · ${r.qty} ${r.asset}${r.network ? " · " + enumLabel(r.network, locale) : ""}`,
                  value: r.quotedRate,
                })),
              ),
              ...s.terms.services.map((svc) => ({
                key: rateKey("services", svc.index),
                label: svc.name,
                value: svc.price,
              })),
            ].map((row, i) => (
              <Field
                key={row.key}
                label={row.label + " · " + o.quoteCcy}
                htmlFor={"quote-" + row.key}
              >
                <Input
                  id={"quote-" + row.key}
                  inputMode="decimal"
                  value={rowRates[row.key] ?? row.value ?? ""}
                  onChange={(e) =>
                    setRowRates((r) => ({ ...r, [row.key]: e.target.value }))
                  }
                  autoFocus={i === 0}
                />
              </Field>
            ))}
          </div>
        ) : (
          <Field
            label={t("orders.form.quotedRate") + " · " + o.quoteCcy}
            htmlFor="quote-rate"
          >
            <Input
              id="quote-rate"
              inputMode="decimal"
              value={rate ?? o.quotedRate ?? ""}
              onChange={(e) => setRate(e.target.value)}
              autoFocus
            />
          </Field>
        )}
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "paid" && allowPayment}
        onOpenChange={closeDialog}
        title={t("orders.paid")}
        body={t("orders.paidBody")}
        onConfirm={() => move("funded")}
      />
      <ConfirmDialog
        open={dialog === "settle" && allowSettlement}
        onOpenChange={closeDialog}
        title={t("orders.settle")}
        body={t("orders.settleBody")}
        onConfirm={() => move("fulfilled")}
      />
      <ErrorBanner message={actionError} className="mb-3" />
      {movementsOpen && !s.standalone && (
        <div className="border-border mb-4 flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm">
          <Button size="sm" disabled aria-describedby="order-settle-hint">
            {t("orders.settle")}
          </Button>
          <p id="order-settle-hint" className="text-muted-foreground flex-1">
            {s.settlementProgress?.failed
              ? t("orders.settlement.failedHint")
              : t("orders.settlement.openHint", {
                  settled: s.settlementProgress?.settled ?? 0,
                  total: s.settlementProgress?.total ?? 0,
                })}
          </p>
        </div>
      )}
      {s.stage === "blocked" && s.settlementProgress?.failed ? (
        <p className="text-destructive mb-3 text-sm">
          {t("orders.settlement.failedHint")}
        </p>
      ) : null}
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
        <SectionTitle>{t("orders.detail.agreed")}</SectionTitle>
        <OrderAgreedRows
          order={s}
          onSettle={canSettleMovements ? setSettling : undefined}
        />
      </section>
      {s.txId && (
        <MovementSettleDialog
          txId={s.txId}
          movement={settling}
          onOpenChange={(v) => !v && setSettling(null)}
          onSaved={() => {
            reload();
            refresh();
          }}
        />
      )}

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
          <dd>{s.txId ? txLink(s.txId) : "—"}</dd>
        </dl>
      </section>

      {o.events.length > 0 && (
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
                  {e.assignment !== undefined ? (
                    <span className="text-sm">
                      {e.assignment
                        ? t("orders.assigned", { name: name(e.assignment) })
                        : t("orders.unassigned")}
                    </span>
                  ) : e.txId &&
                    e.txId === o.customerTxId &&
                    e.status !== "fulfilled" ? (
                    <span className="text-sm">{t("orders.linked")}</span>
                  ) : (
                    <Pill kind="order" value={e.status} />
                  )}
                  <span className="text-muted-foreground num text-xs">
                    {fmtDateTime(e.at, locale)} · {name(e.by)}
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
      )}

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
