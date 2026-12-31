import { useI18n } from "@apollo/kit";
import { PageHeader } from "../components/PageHeader";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Plus, UserPlus } from "lucide-react";
import { call } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { useRefRateText } from "../lib/useRefRateText";
import { Link, useRouter } from "../lib/router";
import { EmptyState, useLocale } from "../components/bits";
import { dictionaries } from "../i18n";
import { inTab } from "./Orders/queue";
import { fmtDateTime } from "../lib/format";

export function Dashboard() {
  const { t } = useI18n();
  const locale = useLocale();
  const labels = dictionaries[locale];
  const { vault, naming, workspace } = useApp();
  const rateText = useRefRateText();
  const { navigate } = useRouter();
  const { data } = useOp(() => call("dashboard.stats"), []);
  const { data: rates } = useOp(() => call("rates.today"), []);
  const { data: openOrders } = useOp(() => call("order.queue", {}), []);

  const tiles: {
    label: string;
    value: number | undefined;
    to: string;
    warn?: boolean;
  }[] = [
    {
      label: naming?.subjects ?? t("dashboard.subjects"),
      value: data?.subjects,
      to: "/subjects",
    },
    {
      label: t("dashboard.incompleteKyc"),
      value: data?.incompleteKyc,
      to: "/subjects",
      warn: (data?.incompleteKyc ?? 0) > 0,
    },
    {
      label: t("dashboard.txThisMonth"),
      value: data?.txThisMonth,
      to: "/transactions",
    },
    {
      label: t("dashboard.unlinkedWallets"),
      value: data?.unlinkedWallets,
      to: "/wallets?owner=unassigned",
      warn: (data?.unlinkedWallets ?? 0) > 0,
    },
    {
      label: t("dashboard.drafts"),
      value: data?.drafts,
      to: "/transactions?status=draft",
    },
    { label: t("dashboard.openCases"), value: data?.openCases, to: "/cases" },
    {
      label: t("dashboard.openOrders"),
      value: openOrders?.rows.filter((o) => inTab(o, "active", openOrders.me))
        .length,
      to: "/orders",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl p-6">
      <PageHeader
        title={t("dashboard.title")}
        description={
          workspace?.offline
            ? t("workspace.reconnecting")
            : workspace
              ? t("workspace.connected", {
                  name: workspace.profile.name,
                  role: t(`workspace.role.${workspace.profile.role}`),
                })
              : t("desktop.overviewHint")
        }
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => navigate("/subjects?new=1")}
            >
              <UserPlus aria-hidden /> {t("dashboard.newSubject")}
            </Button>
            <Button onClick={() => navigate("/transactions/new")}>
              <Plus aria-hidden /> {t("dashboard.addTx")}
            </Button>
          </>
        }
      />
      {vault && !vault.chainOk ? (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive mb-4 flex items-start gap-2 rounded-md border px-3 py-2 text-sm"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("dashboard.chainBroken", { id: vault.chainBreakAt ?? "?" })}
        </div>
      ) : null}
      {rates && rates.missing.length > 0 ? (
        <div
          role="status"
          className="border-warning/40 bg-warning/10 mb-4 flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
        >
          <span className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {rateText("rates.missingBanner", {
              assets: rates.missing.join(", "),
            })}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => navigate("/rates")}
          >
            {!workspace || workspace.profile.role === "owner"
              ? t("rates.enter")
              : rateText("rates.title")}
          </Button>
        </div>
      ) : null}
      <div className="desktop-overview-links">
        {tiles.map((tile) => (
          <Link
            key={tile.label}
            to={tile.to}
            className="transition-colors duration-100"
          >
            <p className="text-muted-foreground truncate text-xs">
              {tile.label}
            </p>
            <p
              className={`num mt-1 text-2xl font-semibold ${tile.warn ? "text-warning-text" : ""}`}
            >
              {tile.value ?? "–"}
            </p>
          </Link>
        ))}
      </div>
      <section className="mt-8">
        <header className="border-border border-b py-3">
          <h2 className="text-sm font-semibold">{t("dashboard.recent")}</h2>
        </header>
        {data && data.recent.length > 0 ? (
          <ul className="divide-border divide-y">
            {data.recent.map((e) => (
              <li
                key={e.id}
                className="flex items-center gap-3 px-4 py-2 text-sm"
              >
                <span className="text-muted-foreground num w-40 shrink-0 text-xs">
                  {fmtDateTime(e.at, locale)}
                </span>
                <span>
                  {labels[`activity.${e.action}`] ??
                    labels[`kyc.event.${e.action}`] ??
                    t("activity.changed")}
                </span>
                <span className="text-muted-foreground truncate text-xs">
                  {e.entityId}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t("dashboard.empty")} />
        )}
      </section>
    </div>
  );
}
