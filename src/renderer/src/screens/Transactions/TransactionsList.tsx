import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
  SuggestionInput,
} from "../../components/controls";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  SETTLEMENTS,
  TX_DIRECTIONS,
  TX_KINDS,
  TX_STATUSES,
  VENUES,
  type TransactionDraft,
} from "@apollo/engine/schema";
import type {
  SubjectListItem,
  TxListItem,
  WalletListItem,
} from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeftRight, Plus } from "lucide-react";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import { listHref } from "../../lib/workspace-href";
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
  failureOf,
  otherFields,
  useLocale,
  type Column,
} from "../../components/bits";
import { AttachModal, type AttachMode } from "../../components/AttachModal";
import {
  fmtDateTime,
  formatMinor,
  fromInputDateTime,
  nowLocalInput,
  offsetForTimezone,
  toInputDateTime,
} from "../../lib/format";
import { enumLabel } from "../../i18n";

export function TransactionsList() {
  const { t } = useI18n();
  const locale = useLocale();
  const { naming, pack } = useApp();
  const showSettlement = pack?.fields["tx.settlement"]?.visible ?? true;
  const { route, navigate } = useRouter();
  const subjectId = route.query.get("subject") ?? undefined;
  const walletId = route.query.get("wallet") ?? undefined;
  const [status, setStatus] = useState<string>(
    route.query.get("status") ?? "all",
  );
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data, loading, error } = useOp(
    async () =>
      status === "draft"
        ? (await call("tx.draft.list")).map((d) => ({ ...d, isDraft: true }))
        : call("tx.list", {
            subjectId,
            walletId,
            query: q,
            from: from || undefined,
            to: to || undefined,
            status: status as never,
          }),
    [subjectId, walletId, q, from, to, status],
  );
  const { data: subject } = useOp(
    async () => (subjectId ? call("subject.get", { id: subjectId }) : null),
    [subjectId],
  );
  const { data: drafts } = useOp(() => call("tx.draft.list"), []);
  const { data: kyt } = useOp(() => call("kyt.summary"), []);

  useEffect(() => {
    if (route.query.get("open") === "first" && data && data.length > 0)
      navigate(`/transactions/${data[0]!.id}`, { replace: true });
  }, [route.query, data, navigate]);

  type Row = TxListItem | (TransactionDraft & { isDraft: true });
  const columns: Column<Row>[] = [
    {
      key: "no",
      header: "#",
      width: "56px",
      cell: (x) =>
        x.localNo ? (
          <LocalNo n={x.localNo} />
        ) : (
          <span className="text-muted-foreground text-xs">draft</span>
        ),
    },
    {
      key: "booked",
      header: t("tx.col.booked"),
      cell: (x) => (
        <span className="num">{fmtDateTime(x.bookedAt, locale)}</span>
      ),
    },
    {
      key: "status",
      header: t("common.status"),
      cell: (x) => <Pill kind="tx" value={x.status} />,
    },
    {
      key: "risk",
      header: t("kyt.listColumn"),
      cell: (x) =>
        kyt?.[x.id] ? <Pill kind="kyt" value={kyt[x.id]!} /> : null,
    },
    {
      key: "dir",
      header: t("tx.col.direction"),
      cell: (x) => enumLabel(x.direction, locale),
    },
    {
      key: "asset",
      header: t("tx.col.asset"),
      cell: (x) => (
        <span className="mono">
          {x.asset}
          {x.assetOut ? ` → ${x.assetOut}` : ""}
        </span>
      ),
    },
    {
      key: "qty",
      header: t("tx.col.qty"),
      align: "right",
      cell: (x) => <Money value={x.qty} />,
    },
    {
      key: "price",
      header: t("tx.col.price"),
      align: "right",
      cell: (x) => <Money value={x.price} />,
    },
    {
      key: "notional",
      header: t("tx.col.notional"),
      align: "right",
      cell: (x) => <Money value={x.notionalQuote} ccy={x.quoteCcy} />,
    },
    {
      key: "fee",
      header: t("tx.col.fee"),
      align: "right",
      cell: (x) =>
        x.feeAmountMinor != null ? (
          <span className="num">
            {formatMinor(x.feeAmountMinor, x.feeDecimals ?? 0, x.feeAsset)}
          </span>
        ) : (
          <Money value={x.fee} ccy={x.feeCcy} />
        ),
    },
    ...(showSettlement
      ? [
          {
            key: "settle",
            header: t("tx.col.settlement"),
            cell: (x: Row) => (
              <span className="text-muted-foreground">
                {enumLabel(x.settlement, locale)}
              </span>
            ),
          } as const,
        ]
      : []),
    {
      key: "subject",
      header: t("tx.col.subject"),
      cell: (x) =>
        "primarySubjectName" in x
          ? (x.primarySubjectName ??
            (x.kind === "internal" ? (
              <span className="text-muted-foreground">
                {enumLabel("internal", locale)}
              </span>
            ) : (
              <span className="text-warning-foreground">—</span>
            )))
          : "—",
    },
  ];

  return (
    <div className="p-6">
      <PageHeader
        title={
          subject
            ? `${naming?.transactions ?? t("tx.title")} · ${subject.meta.displayName}`
            : (naming?.transactions ?? t("tx.title"))
        }
        description={t("tx.description")}
        actions={
          <Button
            onClick={() => navigate("/transactions/new")}
            data-tour="tx-new"
          >
            <Plus aria-hidden /> {t("tx.new")}
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("common.search")}
          placeholder={t("common.search")}
          className="h-8 w-56"
          disabled={status === "draft"}
        />
        <SelectField
          value={status}
          aria-label={t("common.status")}
          onValueChange={(value) => setStatus(value)}
          className="border-input bg-background h-8 rounded-md border px-2 text-sm"
        >
          <SelectOption value="all">{t("common.all")}</SelectOption>
          {TX_STATUSES.filter((s) => s !== "draft").map((s) => (
            <SelectOption key={s} value={s}>
              {enumLabel(s, locale)}
            </SelectOption>
          ))}
          <SelectOption value="draft">
            {t("tx.drafts")} ({drafts?.length ?? 0})
          </SelectOption>
        </SelectField>
        <Input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="h-8 w-40"
          aria-label={t("exports.from")}
        />
        <Input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="h-8 w-40"
          aria-label={t("exports.to")}
        />
        {subjectId || walletId ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/transactions")}
          >
            {t("common.all")}
          </Button>
        ) : null}
      </div>
      <ErrorBanner message={error} />
      <div className="border-border bg-card rounded-md border">
        <DataTable
          tourId="tx-table"
          rows={(data ?? []) as Row[]}
          loading={loading}
          columns={
            route.segments[1]
              ? ["asset", "qty", "status"].map((key) =>
                  columns.find((column) => column.key === key)!,
                )
              : columns
          }
          selectedKey={route.segments[1]}
          rowKey={(x) => x.id}
          onOpen={(x) => navigate(`/transactions/${x.id}`)}
          empty={
            <EmptyState
              icon={ArrowLeftRight}
              title={t("tx.empty")}
              action={
                <Button size="sm" onClick={() => navigate("/transactions/new")}>
                  <Plus aria-hidden /> {t("tx.new")}
                </Button>
              }
            />
          }
        />
      </div>
    </div>
  );
}
