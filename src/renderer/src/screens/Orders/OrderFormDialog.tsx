import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import {
  NETWORKS,
  ORDER_SIDES,
  ORDER_SIDE_ROWS,
  type OrderMeta,
} from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../../components/RecordDialog";
import {
  Input,
  SelectField,
  SelectOption,
  SuggestionInput,
} from "../../components/controls";
import {
  ErrorBanner,
  Field,
  failureOf,
  useLocale,
} from "../../components/bits";
import { enumLabel } from "../../i18n";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { OrderRowsEditor } from "./OrderRowsEditor";
import { OrderServicesEditor } from "./OrderServicesEditor";
import {
  emptyRow,
  emptyService,
  orderQuoteCcy,
  sideLabel,
  toRowInput,
  toServiceInput,
  usesRows,
  type RowDraft,
  type ServiceDraft,
} from "./rows";

/**
 * Record a customer request: who, what, how much, at what rate. Buy, sell and
 * exchange take several crypto rows per side; consultancy takes named services.
 */
export function OrderFormDialog({
  open,
  onOpenChange,
  subjectId: presetSubject,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subjectId?: string;
  onSaved: (o: OrderMeta) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { pack } = useApp();
  const [busy, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [f, setF] = useState({
    subjectId: "",
    side: "buy" as (typeof ORDER_SIDES)[number],
    asset: "USDT",
    network: "tron",
    qty: "",
    /** Null until typed: the pack's currency is shown and sent. */
    quoteCcy: null as string | null,
    quotedRate: "",
    dueAt: "",
    note: "",
    gives: [emptyRow()] as RowDraft[],
    receives: [emptyRow()] as RowDraft[],
    services: [emptyService()] as ServiceDraft[],
  });
  const { data: subjects } = useOp(() => call("subject.list", {}), []);
  const { data: assets } = useOp(() => call("assets.get"), []);
  useEffect(() => {
    if (!open) return;
    setDirty(false);
    setFailure(null);
    setF((s) => ({
      ...s,
      subjectId: presetSubject ?? "",
      qty: "",
      quoteCcy: null,
      quotedRate: "",
      note: "",
      dueAt: "",
      gives: [emptyRow()],
      receives: [emptyRow()],
      services: [emptyService()],
    }));
  }, [open, presetSubject]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => {
    setDirty(true);
    setF((s) => ({ ...s, [k]: v }));
  };
  const errFor = (field: string) =>
    failure?.field === field ? failureMessage(failure, locale) : null;
  const customers = (subjects ?? []).filter((s) => !s.deletedAt);
  const quoteCcy = orderQuoteCcy(f.quoteCcy, pack);
  const rows = usesRows(f.side);
  const lists = ORDER_SIDE_ROWS[f.side];
  const cryptoAssets = (assets?.crypto ?? []).map((a) => ({
    code: a.code,
    networks: [...(a.networks ?? [])],
  }));
  const networks = assets?.crypto.find(
    (a) => a.code === f.asset.trim().toUpperCase(),
  )?.networks ?? [...NETWORKS];

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className={rows ? "max-w-2xl" : "max-w-lg"}>
        <DialogHeader>
          <DialogTitle>{t("orders.new")}</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setFailure(null);
              try {
                const common = {
                  subjectId: f.subjectId,
                  side: f.side,
                  quoteCcy: quoteCcy.trim().toUpperCase(),
                  dueAt: f.dueAt || null,
                  note: f.note,
                };
                const rec = await call(
                  "order.create",
                  rows
                    ? {
                        ...common,
                        ...(lists.includes("gives")
                          ? { gives: f.gives.map(toRowInput) }
                          : {}),
                        ...(lists.includes("receives")
                          ? { receives: f.receives.map(toRowInput) }
                          : {}),
                        ...(lists.includes("services")
                          ? { services: f.services.map(toServiceInput) }
                          : {}),
                      }
                    : {
                        ...common,
                        asset: f.asset.trim().toUpperCase(),
                        network: f.network.trim() || null,
                        qty: f.qty.trim(),
                        quotedRate: f.quotedRate.trim() || null,
                      },
                );
                onOpenChange(false);
                onSaved(rec.meta);
              } catch (err) {
                setFailure(failureOf(err));
              }
            });
          }}
        >
          <ErrorBanner failure={failure} />
          <Field
            label={t("orders.form.user")}
            htmlFor="of-user"
            hint={t("orders.form.kycHint")}
            error={errFor("subjectId") ?? errFor("primarySubjectId")}
          >
            <SelectField
              id="of-user"
              value={f.subjectId}
              onValueChange={(v) => set("subjectId", v)}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              <SelectOption value="">{t("tx.form.pickSubject")}</SelectOption>
              {customers.map((s) => (
                <SelectOption key={s.id} value={s.id}>
                  #{s.localNo} · {s.displayName} ·{" "}
                  {enumLabel(s.kycStatus, locale)}
                </SelectOption>
              ))}
            </SelectField>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("orders.form.side")} htmlFor="of-side">
              <SelectField
                id="of-side"
                value={f.side}
                onValueChange={(v) => {
                  const side = ORDER_SIDES.find((x) => x === v);
                  if (side) set("side", side);
                }}
                className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
              >
                {ORDER_SIDES.map((side) => (
                  <SelectOption key={side} value={side}>
                    {sideLabel(side, locale, t)}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
            <Field label={t("orders.form.quoteCcy")} htmlFor="of-ccy">
              <SuggestionInput
                id="of-ccy"
                value={quoteCcy}
                onValueChange={(v) => set("quoteCcy", v)}
                suggestions={assets?.fiat.map((a) => a.code) ?? []}
                aria-label={t("orders.form.quoteCcy")}
                className="mono h-8"
                maxLength={3}
                required
              />
            </Field>
            {!rows && (
              <>
                <Field
                  label={t("orders.form.qty")}
                  htmlFor="of-qty"
                  error={errFor("qty")}
                >
                  <Input
                    id="of-qty"
                    inputMode="decimal"
                    value={f.qty}
                    onChange={(e) => set("qty", e.target.value)}
                    className="num h-8"
                    placeholder="10000"
                    required
                    autoFocus
                  />
                </Field>
                <Field label={t("orders.form.asset")} htmlFor="of-asset">
                  <SuggestionInput
                    id="of-asset"
                    value={f.asset}
                    onValueChange={(v) => set("asset", v)}
                    suggestions={assets?.crypto.map((a) => a.code) ?? []}
                    aria-label={t("orders.form.asset")}
                    className="mono h-8"
                    required
                  />
                </Field>
                <Field label={t("orders.form.network")} htmlFor="of-network">
                  <SuggestionInput
                    id="of-network"
                    value={f.network}
                    onValueChange={(v) => set("network", v)}
                    suggestions={networks}
                    formatOption={(id) => enumLabel(id, locale)}
                    aria-label={t("orders.form.network")}
                    className="mono h-8"
                  />
                </Field>
                <Field
                  label={t("orders.form.quotedRate")}
                  htmlFor="of-rate"
                  hint={t("orders.form.quotedRateHint")}
                  error={errFor("quotedRate")}
                >
                  <Input
                    id="of-rate"
                    inputMode="decimal"
                    value={f.quotedRate}
                    onChange={(e) => set("quotedRate", e.target.value)}
                    className="num h-8"
                    placeholder="390.00"
                  />
                </Field>
              </>
            )}
            <Field
              label={t("orders.form.due")}
              htmlFor="of-due"
              className="col-span-2"
            >
              <Input
                id="of-due"
                type="date"
                value={f.dueAt}
                onChange={(e) => set("dueAt", e.target.value)}
                className="num h-8 w-44"
              />
            </Field>
          </div>
          {lists.includes("gives") && (
            <OrderRowsEditor
              id="of-gives"
              title={t("orders.rows.gives")}
              rows={f.gives}
              onChange={(v) => set("gives", v)}
              assets={cryptoAssets}
            />
          )}
          {lists.includes("receives") && (
            <OrderRowsEditor
              id="of-receives"
              title={t("orders.rows.receives")}
              rows={f.receives}
              onChange={(v) => set("receives", v)}
              assets={cryptoAssets}
            />
          )}
          {lists.includes("services") && (
            <OrderServicesEditor
              id="of-services"
              services={f.services}
              onChange={(v) => set("services", v)}
              ccy={quoteCcy.trim().toUpperCase()}
            />
          )}
          {rows && (
            <p className="text-muted-foreground text-xs">
              {t("orders.form.quotedRateHint")}
            </p>
          )}
          <Field label={t("orders.form.note")} htmlFor="of-note">
            <Textarea
              id="of-note"
              value={f.note}
              onChange={(e) => set("note", e.target.value)}
              rows={2}
            />
          </Field>
          <DialogFooter>
            <RecordDialogCancel />
            <Button type="submit" disabled={busy || !f.subjectId}>
              {busy ? t("common.loading") : t("orders.form.create")}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
