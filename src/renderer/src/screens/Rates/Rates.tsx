import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { RateEntry } from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import { Input } from "../../components/controls";
import { PageHeader } from "../../components/PageHeader";
import {
  DataTable,
  EmptyState,
  ErrorBanner,
  Field,
  SectionTitle,
  failureOf,
  useLocale,
  type Column,
} from "../../components/bits";
import { call } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRefRateText } from "../../lib/useRefRateText";
import { useRouter } from "../../lib/router";
import { fmtDate, fmtDateTime } from "../../lib/format";

const RATE_RE = /^\d+(\.\d+)?$/;

/** Daily pack reference rate per stablecoin, entered by hand. */
export function Rates() {
  const { t } = useI18n();
  const locale = useLocale();
  const { workspace } = useApp();
  const rateText = useRefRateText();
  const canEdit = !workspace || workspace.profile.role === "owner";
  const { route } = useRouter();
  const { data: today } = useOp(() => call("rates.today"), []);
  const [date, setDate] = useState(route.query.get("date") ?? "");
  const day = date || today?.date || "";
  const { data: history, reload } = useOp(() => call("rates.list", {}), []);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);

  const forDay = (history ?? []).filter((r) => r.date === day);
  useEffect(() => {
    setValues({});
    setSaved(false);
  }, [day]);
  const coins = today?.stablecoins ?? [];
  const stored = new Map(forDay.map((r) => [r.asset, r.rate]));
  const changed = coins.filter(
    (c) => (values[c] ?? "").trim() && values[c]!.trim() !== stored.get(c),
  );
  const invalid = changed.some((c) => !RATE_RE.test(values[c]!.trim()));

  async function save() {
    if (!canEdit || busy) return;
    setBusy(true);
    setFailure(null);
    setSaved(false);
    try {
      for (const asset of changed)
        await call("rates.record", {
          date: day,
          asset,
          rate: values[asset]!.trim(),
        });
      setValues({});
      setSaved(true);
      reload();
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }

  const columns: Column<RateEntry>[] = [
    {
      key: "date",
      header: t("rates.date"),
      cell: (r) => <span className="num">{fmtDate(r.date, locale)}</span>,
      width: "140px",
    },
    {
      key: "asset",
      header: t("rates.asset"),
      cell: (r) => <span className="mono">{r.asset}</span>,
      width: "90px",
    },
    {
      key: "rate",
      header: rateText("rates.rate"),
      align: "right",
      cell: (r) => <span className="num">{r.rate}</span>,
      width: "140px",
    },
    {
      key: "at",
      header: t("rates.enteredBy"),
      cell: (r) => (
        <span className="text-muted-foreground num text-xs">
          {fmtDateTime(r.at, locale)} · {r.enteredBy}
        </span>
      ),
    },
    {
      key: "remove",
      header: "",
      width: "48px",
      cell: (r) =>
        canEdit && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("rates.remove")}
            title={t("rates.remove")}
            onClick={(e) => {
              e.stopPropagation();
              void call("rates.remove", { date: r.date, asset: r.asset })
                .then(reload)
                .catch((err) => setFailure(failureOf(err)));
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        ),
    },
  ];

  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title={rateText("rates.title")}
        description={rateText("rates.description")}
      />
      <form
        className="border-border bg-card space-y-4 rounded-md border p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("rates.forDate")} htmlFor="rates-date">
            <Input
              id="rates-date"
              type="date"
              value={day}
              max={today?.date}
              onChange={(e) => {
                setSaved(false);
                setDate(e.target.value);
              }}
              className="num h-8 w-44"
              required
            />
          </Field>
          {today && day !== today.date ? (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="px-0"
              onClick={() => setDate(today.date)}
            >
              {t("rates.today")}
            </Button>
          ) : null}
        </div>
        {coins.length === 0 && today ? (
          <p className="text-muted-foreground text-sm">
            {t("rates.noStablecoins")}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {coins.map((c) => {
              const v = values[c] ?? stored.get(c) ?? "";
              const bad = v.trim() !== "" && !RATE_RE.test(v.trim());
              return (
                <Field
                  key={c}
                  label={`${c} · ${rateText("rates.rate")}`}
                  htmlFor={`rate-${c}`}
                  error={bad ? t("common.invalidNumber") : null}
                >
                  <Input
                    id={`rate-${c}`}
                    readOnly={!canEdit || busy}
                    inputMode="decimal"
                    value={v}
                    onChange={(e) => {
                      setSaved(false);
                      setValues((s) => ({ ...s, [c]: e.target.value }));
                    }}
                    className="num h-8"
                    placeholder="386.40"
                    aria-invalid={bad}
                  />
                </Field>
              );
            })}
          </div>
        )}
        <p className="text-muted-foreground text-xs">
          {t(canEdit ? "rates.hint" : "workspace.error.OWNER_REQUIRED")}
        </p>
        <ErrorBanner failure={failure} />
        {canEdit && (
          <div className="flex items-center justify-end gap-3">
            {saved ? (
              <span className="text-muted-foreground text-xs" role="status">
                {t("rates.saved")}
              </span>
            ) : null}
            <Button
              type="submit"
              disabled={busy || !day || changed.length === 0 || invalid}
            >
              {t("rates.save")}
            </Button>
          </div>
        )}
      </form>
      <section className="mt-8">
        <SectionTitle>{t("rates.history")}</SectionTitle>
        <div className="border-border bg-card rounded-md border">
          <DataTable
            rows={history ?? []}
            columns={columns}
            rowKey={(r) => r.id}
            onOpen={(r) => setDate(r.date)}
            loading={!history}
            empty={<EmptyState title={t("rates.empty")} />}
          />
        </div>
      </section>
    </div>
  );
}
