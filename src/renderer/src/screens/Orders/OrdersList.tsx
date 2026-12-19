import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { OrderListItem as Row } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import {
  ArrowUpRight,
  ClipboardList,
  FolderOpen,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Input, SelectField, SelectOption } from "../../components/controls";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Pill,
  useLocale,
  type Column,
} from "../../components/bits";
import { call, errorText } from "../../lib/casp";
import type { OpResult } from "@apollo/engine/protocol";
import { useApp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { fmtDate, fmtDateTime, fmtMoney } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { OrderFormDialog } from "./OrderFormDialog";
import { OrderStage } from "./OrderStage";
import { OrderCheck } from "./OrderCheck";
import { elapsed, filters, inTab, matchOrder, nextAction, tabs } from "./queue";
import { orderHeadline, sideLabel } from "./rows";

export function OrdersList({
  data,
  loading,
  error,
  reload,
  name,
}: {
  data: OpResult<"order.queue"> | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  name: (id?: string) => string;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { workspace } = useApp();
  const { route, navigate, setQuery } = useRouter();
  const q = route.query;
  const split = !!route.segments[1];
  const subjectId = q.get("subject") ?? undefined;
  const tab = tabs.find((key) => key === q.get("queue")) ?? "active";
  const [formOpen, setFormOpen] = useState(q.get("new") === "1");
  const [showFilters, setShowFilters] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [assigning, setAssigning] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const isNew = q.get("new") === "1";
  useEffect(() => setFormOpen(isNew), [isNew]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const update = (key: string, value: string) =>
    setQuery({ [key]: value || null }, { replace: true });
  const filterCount = filters.filter((key) => q.has(key)).length;
  const reset = (nextTab = "active") =>
    setQuery(
      {
        ...Object.fromEntries(
          [...filters, "q", "subject"].map((key) => [key, null]),
        ),
        queue: nextTab,
      },
      { replace: true },
    );
  const rows = data?.rows ?? [];
  const me = data?.me ?? "";
  const operators = data?.operators ?? [];
  const matches = rows.filter((o) => matchOrder(o, q));
  const visible = matches.filter((o) => inTab(o, tab, me));
  if (["active", "mine", "unassigned", "attention"].includes(tab))
    visible.sort((a, b) => Number(b.attention) - Number(a.attention));
  const labels = {
    active: t("orders.filter.open"),
    mine: t("orders.mine"),
    unassigned: t("orders.unassigned"),
    attention: t("orders.attention"),
    ready: t("orders.stage.ready"),
    completed: t("orders.stage.completed"),
    all: t("common.all"),
  };
  async function assign(o: Row, operatorId: string) {
    setAssigning(o.id);
    setFailure(null);
    try {
      const saved = await call("order.assign", {
        id: o.id,
        operatorId: operatorId || null,
      });
      reload();
      if (o.standalone) navigate("/orders/" + saved.meta.id);
    } catch (err) {
      setFailure(errorText(err, locale));
    } finally {
      setAssigning(null);
    }
  }
  const link = (label: React.ReactNode, to: string, className = "") => (
    <button
      type="button"
      className={"text-left hover:underline underline-offset-2 " + className}
      onClick={(e) => {
        e.stopPropagation();
        navigate(to);
      }}
    >
      {label}
    </button>
  );
  const customer: Column<Row> = {
    key: "customer",
    header: t("orders.col.user"),
    cell: (o) => (
      <div className="grid gap-0.5">
        {link(
          o.subjectName ?? "—",
          "/subjects/" + o.subjectId,
          "max-w-44 truncate font-medium",
        )}
        <div className="text-muted-foreground flex items-center gap-2 text-xs">
          <span title={fmtDateTime(o.openedAt, locale)}>
            {link(
              (o.standalone ? "TX " : "") + "#" + o.localNo,
              "/orders/" + o.id,
            )}{" "}
            ·{" "}
            {o.closedAt
              ? fmtDate(o.closedAt, locale)
              : elapsed(o.openedAt, locale, now)}
          </span>
          {o.overdue && (
            <span
              className="text-destructive"
              title={t("orders.col.due") + " · " + fmtDate(o.dueAt, locale)}
            >
              {fmtDate(o.dueAt, locale)}
            </span>
          )}
          {o.cases.length > 0 &&
            link(
              <span
                title={o.cases.map((c) => c.title).join("\n")}
                className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400"
              >
                <FolderOpen className="size-3.5" aria-label={t("nav.cases")} />
                {o.cases.length}
              </span>,
              "/cases/" + o.cases[0]!.id,
            )}
        </div>
      </div>
    ),
  };
  const chain = (o: Row) =>
    link(
      o.network ? enumLabel(o.network, locale) : "—",
      o.walletId
        ? "/wallets/" + o.walletId
        : "/subjects/" + o.subjectId + "?tab=wallets",
      "whitespace-nowrap",
    );
  const amount: Column<Row> = {
    key: "amount",
    header: t("tx.form.amount"),
    cell: (o) => {
      const { primary, more } = orderHeadline(o);
      return (
        <div className="whitespace-nowrap">
          <span className="num font-medium">{primary}</span>
          {more > 0 && (
            <span
              className="text-muted-foreground ml-1 text-xs font-medium"
              title={[...o.terms.gives, ...o.terms.receives]
                .map((r) => `${r.qty} ${r.asset}`)
                .concat(o.terms.services.map((svc) => svc.name))
                .join("\n")}
            >
              {t("orders.rows.more", { n: more })}
            </span>
          )}
          {o.network && !split && !more && (
            <span className="order-inline-chain text-muted-foreground text-xs">
              {" "}
              · {chain(o)}
            </span>
          )}
          <div className="text-muted-foreground text-xs">
            {sideLabel(o.side, locale, t)}
            {o.quoteTotal ? " · " + fmtMoney(o.quoteTotal, o.quoteCcy) : ""}
          </div>
        </div>
      );
    },
  };
  const status: Column<Row> = {
    key: "status",
    header: t("common.status"),
    cell: (o) => <OrderStage stage={o.stage} />,
  };
  const checks = (["kyc", "kyt", "payment", "settlement"] as const).map(
    (kind): Column<Row> => ({
      key: kind,
      header:
        kind === "payment"
          ? t("orders.payment")
          : kind === "settlement"
            ? t("tx.col.settlement")
            : kind.toUpperCase(),
      className: "text-center",
      cell: (o) =>
        kind === "settlement" &&
        o.settlementProgress &&
        o.settlement !== "settled" ? (
          <span className="inline-flex items-center gap-0.5">
            <OrderCheck order={o} kind={kind} />
            <span className="num text-muted-foreground text-xs" aria-hidden>
              {o.settlementProgress.settled}/{o.settlementProgress.total}
            </span>
          </span>
        ) : (
          <OrderCheck order={o} kind={kind} />
        ),
    }),
  );
  const columns: Column<Row>[] = [
    customer,
    amount,
    {
      key: "chain",
      className: "order-chain",
      header: t("orders.form.network"),
      cell: chain,
    },
    ...checks.slice(0, 2),
    {
      key: "risk",
      header: t("orders.risk"),
      cell: (o) =>
        o.risk
          ? link(
              <Pill kind="risk" value={o.risk} />,
              "/subjects/" + o.subjectId + "?tab=risk",
            )
          : "—",
    },
    ...checks.slice(2),
    {
      key: "operator",
      header: t("workspace.role.operator"),
      cell: (o) =>
        o.closedAt || o.seed ? (
          <span
            className="text-muted-foreground block max-w-32 truncate"
            title={name(o.operatorId)}
          >
            {o.operatorId ? name(o.operatorId) : "—"}
          </span>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <SelectField
              aria-label={t("workspace.role.operator") + " #" + o.localNo}
              title={name(o.operatorId)}
              disabled={!!assigning || workspace?.offline}
              className={
                "h-8 w-full min-w-24 max-w-32 border-0 bg-transparent px-1 text-xs shadow-none hover:bg-accent " +
                (!o.operatorId ? "text-muted-foreground" : "")
              }
              value={o.operatorId ?? ""}
              onValueChange={(id) => void assign(o, id)}
            >
              <SelectOption value="">{t("orders.unassigned")}</SelectOption>
              {o.operatorId &&
                !operators.some((op) => op.id === o.operatorId) && (
                  <SelectOption value={o.operatorId} disabled>
                    {t("orders.former")}
                  </SelectOption>
                )}
              {operators.map((op) => (
                <SelectOption key={op.id} value={op.id}>
                  {name(op.id)}
                </SelectOption>
              ))}
            </SelectField>
          </div>
        ),
    },
    status,
    {
      key: "action",
      className: "order-next",
      header: t("orders.next"),
      align: "right",
      cell: (o) => {
        const [label, to] = nextAction(o);
        return (
          <button
            type="button"
            className="text-primary hover:bg-accent inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium"
            disabled={
              label === "orders.assign" && (!!assigning || workspace?.offline)
            }
            onClick={(e) => {
              e.stopPropagation();
              if (label === "orders.assign") void assign(o, me);
              else navigate(to);
            }}
          >
            {t(label)}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </button>
        );
      },
    },
  ];
  const filterLabels = {
    operator: t("workspace.role.operator"),
    risk: t("orders.risk"),
    asset: t("tx.form.asset"),
    network: t("orders.form.network"),
    kyc: "KYC",
    kyt: "KYT",
    stage: t("common.status"),
    from: t("tx.filter.from"),
    to: t("tx.filter.to"),
  };
  const add = (
    <Button onClick={() => setFormOpen(true)}>
      <Plus aria-hidden />
      {t("orders.new")}
    </Button>
  );
  return (
    <div className="p-6">
      <PageHeader
        title={t("orders.title")}
        description={!split && t("orders.description")}
        actions={add}
      />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="order-tabs flex flex-wrap gap-1">
          {tabs.map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={tab === key}
              onClick={() => update("queue", key)}
              className="text-muted-foreground hover:bg-accent aria-pressed:bg-accent aria-pressed:text-foreground inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-xs font-medium"
            >
              {labels[key]}
              <span className="tabular-nums opacity-75">
                {matches.filter((o) => inTab(o, key, me)).length}
              </span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex max-w-full items-center gap-2">
          <div className="relative">
            <Search
              aria-hidden
              className="text-muted-foreground pointer-events-none absolute top-2 left-2.5 size-4"
            />
            <Input
              type="search"
              aria-label={t("orders.search")}
              placeholder={t("orders.search")}
              className="h-8 w-64 max-w-full pl-8 text-xs"
              value={q.get("q") ?? ""}
              onChange={(e) => update("q", e.target.value)}
            />
          </div>
          <Button
            size="sm"
            variant="outline"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
          >
            <SlidersHorizontal aria-hidden />
            {t("orders.filters")}
            {filterCount ? " · " + filterCount : ""}
          </Button>
        </div>
      </div>
      {showFilters && (
        <div className="mb-4 flex flex-wrap items-end gap-2">
          {filters.map((key) => {
            const title = filterLabels[key];
            const value = q.get(key) ?? "";
            const options =
              key === "from" || key === "to"
                ? null
                : key === "operator"
                  ? operators.map((op) => op.id)
                  : [
                      ...new Set(
                        rows.map((o) => o[key]).filter((v) => v != null),
                      ),
                    ];
            return (
              <label key={key} className="grid gap-1 text-xs">
                <span className="text-muted-foreground">{title}</span>
                {options ? (
                  <SelectField
                    aria-label={title}
                    className="h-8 max-w-52 text-xs"
                    value={value}
                    onValueChange={(v) => update(key, v)}
                  >
                    <SelectOption value="">{t("common.all")}</SelectOption>
                    {options.map((v) => (
                      <SelectOption key={v} value={v}>
                        {key === "operator"
                          ? name(v)
                          : key === "stage"
                            ? t("orders.stage." + v)
                            : enumLabel(v, locale)}
                      </SelectOption>
                    ))}
                  </SelectField>
                ) : (
                  <Input
                    type="date"
                    className="h-8 w-36 text-xs"
                    value={value}
                    onChange={(e) => update(key, e.target.value)}
                  />
                )}
              </label>
            );
          })}
          <Button size="sm" variant="ghost" onClick={() => reset()}>
            {t("orders.reset")}
          </Button>
        </div>
      )}
      {subjectId && (
        <Button
          size="sm"
          variant="outline"
          className="mb-3"
          onClick={() => update("subject", "")}
        >
          {rows[0]?.subjectName ?? subjectId}
          <X aria-hidden />
        </Button>
      )}
      <ErrorBanner message={failure ?? error} />
      <div className="order-queue bg-card">
        <DataTable
          rows={visible}
          loading={loading}
          columns={split ? [customer, amount, status] : columns}
          selectedKey={route.segments[1]}
          rowKey={(o) => o.id}
          onOpen={(o) => navigate("/orders/" + o.id)}
          empty={
            <EmptyState
              icon={ClipboardList}
              title={rows.length ? t("common.noResults") : t("orders.empty")}
              action={
                rows.length ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reset("all")}
                  >
                    {t("common.all")} · {rows.length}
                  </Button>
                ) : (
                  add
                )
              }
            />
          }
        />
      </div>
      <OrderFormDialog
        open={formOpen}
        subjectId={subjectId}
        onOpenChange={(v) => {
          setFormOpen(v);
          if (!v && isNew) update("new", "");
        }}
        onSaved={(o) => {
          reload();
          navigate("/orders/" + o.id);
        }}
      />
    </div>
  );
}
