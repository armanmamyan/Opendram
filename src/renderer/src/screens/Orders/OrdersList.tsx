import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { ORDER_STATUSES } from "@apollo/engine/schema";
import type { OrderListItem } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import { Plus, ShoppingCart } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { SelectField, SelectOption } from "../../components/controls";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  LocalNo,
  Money,
  Pill,
  useLocale,
  type Column,
} from "../../components/bits";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { useRouter } from "../../lib/router";
import { fmtDate } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { OrderFormDialog } from "./OrderFormDialog";

export function OrdersList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { route, navigate, setQuery } = useRouter();
  const subjectId = route.query.get("subject") ?? undefined;
  const [status, setStatus] = useState("open");
  const { data, loading, error, reload } = useOp(
    () => call("order.list", { status: status as "open", subjectId }),
    [status, subjectId],
  );
  const [formOpen, setFormOpen] = useState(route.query.get("new") === "1");
  useEffect(() => setFormOpen(route.query.get("new") === "1"), [route.query]);

  const columns: Column<OrderListItem>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (o) => <LocalNo n={o.localNo} />,
    },
    {
      key: "user",
      header: t("orders.col.user"),
      cell: (o) => <span className="font-medium">{o.subjectName ?? "—"}</span>,
    },
    {
      key: "order",
      header: t("orders.col.order"),
      cell: (o) => (
        <span className="mono">
          {enumLabel(o.side, locale)} {o.qty} {o.asset}
          {o.network ? (
            <span className="text-muted-foreground"> · {o.network}</span>
          ) : null}
        </span>
      ),
    },
    {
      key: "rate",
      header: t("orders.col.rate"),
      align: "right",
      cell: (o) => <Money value={o.quotedRate} ccy={o.quoteCcy} />,
    },
    {
      key: "sourced",
      header: t("orders.col.sourced"),
      align: "right",
      cell: (o) => <span className="num">{o.sourcedQty}</span>,
    },
    {
      key: "status",
      header: t("common.status"),
      cell: (o) => <Pill kind="order" value={o.status} />,
    },
    {
      key: "due",
      header: t("orders.col.due"),
      cell: (o) => (
        <span className="num">{o.dueAt ? fmtDate(o.dueAt, locale) : "—"}</span>
      ),
    },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title={t("orders.title")}
        description={t("orders.description")}
        actions={
          <Button onClick={() => setFormOpen(true)}>
            <Plus aria-hidden /> {t("orders.new")}
          </Button>
        }
      />
      <div className="mb-3">
        <SelectField
          value={status}
          aria-label={t("common.status")}
          onValueChange={setStatus}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
        >
          <SelectOption value="open">{t("orders.filter.open")}</SelectOption>
          <SelectOption value="all">{t("common.all")}</SelectOption>
          {ORDER_STATUSES.map((s) => (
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
              ? ["user", "order", "status"].map((k) =>
                  columns.find((c) => c.key === k)!,
                )
              : columns
          }
          selectedKey={route.segments[1]}
          rowKey={(o) => o.id}
          onOpen={(o) => navigate(`/orders/${o.id}`)}
          empty={
            <EmptyState
              icon={ShoppingCart}
              title={t("orders.empty")}
              action={
                <Button size="sm" onClick={() => setFormOpen(true)}>
                  <Plus aria-hidden /> {t("orders.new")}
                </Button>
              }
            />
          }
        />
      </div>
      <OrderFormDialog
        open={formOpen}
        subjectId={subjectId}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o && route.query.get("new") === "1")
            setQuery({ new: null }, { replace: true });
        }}
        onSaved={(o) => {
          reload();
          navigate(`/orders/${o.id}`);
        }}
      />
    </div>
  );
}
