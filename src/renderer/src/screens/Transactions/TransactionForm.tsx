import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
  SuggestionInput,
} from "../../components/controls";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../../components/PageHeader";
import {
  NETWORKS,
  packRateRequiredQuoteCcys,
  packVatRateBpsDefault,
  SETTLEMENTS,
  TX_DIRECTIONS,
  TX_KINDS,
} from "@apollo/engine/schema";
import type {
  SubjectListItem,
  TxListItem,
  WalletListItem,
} from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { SelectGroup, SelectLabel } from "@/components/ui/select";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { useRouter, useNavigationGuard } from "../../lib/router";
import { listHref } from "../../lib/workspace-href";
import {
  EnumSelect,
  ErrorBanner,
  Field,
  failureOf,
  useLocale,
} from "../../components/bits";
import {
  applyCustomExtras,
  CustomFieldInput,
  customFieldRequired,
  packWarningText,
  shownCustomFields,
} from "../../components/pack";
import { offsetForTimezone } from "../../lib/format";
import { enumLabel } from "../../i18n";
import { KycGateNotice } from "../../components/kyc";
import { MoreDetails } from "./form/MoreDetails";
import { RatesBlock } from "./form/RatesBlock";
import { TxSection } from "./form/TxSection";
import {
  buildTxPayload,
  hasMoreDetails,
  initialTxForm,
  isDecimalInput,
  isMoreDetailField,
  usesTxRate,
  type TxForm,
  type TxFormApi,
} from "./form/tx-form";

/** Single form for new tx, draft edit, and (via `adjustOf`) posted-tx adjustment. */
export function TransactionForm({
  draftId,
  adjustOf,
}: {
  draftId?: string;
  adjustOf?: TxListItem;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { vault, pack, naming } = useApp();
  const visible = (key: string): boolean => pack?.fields[key]?.visible ?? true;
  const required = (key: string): boolean =>
    pack?.fields[key]?.required ?? false;
  const vatRateBpsDefault = pack ? packVatRateBpsDefault(pack) : undefined;
  const { navigate, route } = useRouter();
  const tz = vault?.timezone ?? pack?.timezone ?? "UTC";
  const offset = useMemo(() => offsetForTimezone(tz), [tz]);
  const { data: draft } = useOp(
    async () => (draftId ? call("tx.get", { id: draftId }) : null),
    [draftId],
  );
  const { data: assets } = useOp(() => call("assets.get"), []);
  const { data: ratesToday } = useOp(() => call("rates.today"), []);
  const { data: subjects } = useOp(
    () => call("subject.list", { status: "all" }),
    [],
  );
  const { data: wallets } = useOp(() => call("wallet.list", {}), []);
  // Opened from a client order: pre-fill, then link the posted row back.
  const orderId = adjustOf
    ? null
    : draftId
      ? draft?.orderId
      : route.query.get("order");
  const orderRole =
    (draftId ? draft?.orderRole : route.query.get("orderRole")) === "sourcing"
      ? "sourcing"
      : "fulfil";
  const { data: order, error: orderError } = useOp(
    async () => (orderId ? call("order.get", { id: orderId }) : null),
    [orderId],
  );
  const [f, setF] = useState<TxForm | null>(null);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const allowNavigation = useNavigationGuard(dirty);
  const [reason, setReason] = useState("");
  const [extras, setExtras] = useState<Record<string, unknown>>({});
  const [storedExtras, setStoredExtras] = useState<Record<string, unknown>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    const src = adjustOf ?? (draft && "isDraft" in draft ? draft : null);
    if (draftId && !draft) return;
    if (orderId && !order) return;
    setDirty(false);
    const next = initialTxForm(src, {
      tz,
      subjectId: route.query.get("subject"),
      adjusting: Boolean(adjustOf),
      quoteCcy: pack?.quoteCcy,
      vatRateBpsDefault,
    });
    if (order && !src) {
      const o = order.meta;
      next.asset = o.asset;
      next.network = o.network ?? "";
      next.direction = o.side;
      if (orderRole === "sourcing") {
        // The desk's own market purchase: internal, no client on the row.
        const left = Number(o.qty) - Number(order.summary.sourcedQty);
        next.kind = "internal";
        next.primarySubjectId = "";
        next.qty = left > 0 ? String(left) : o.qty;
        next.quoteCcy = "USD";
        next.venue = "platform";
        next.note = tRef.current("tx.form.noteSourcing", { no: o.localNo });
      } else {
        next.primarySubjectId = o.subjectId;
        next.qty = o.qty;
        next.quoteCcy = o.quoteCcy;
        next.txRate = o.quotedRate ?? "";
        next.price = o.quotedRate ?? "";
        next.note = tRef.current("tx.form.noteDelivery", { no: o.localNo });
      }
    }
    setF(next);
    setMoreOpen(
      hasMoreDetails(next) ||
        next.direction === "fee" ||
        Object.keys(src?.extras ?? {}).length > 0,
    );
    const rawExtras = src?.extras ?? {};
    setStoredExtras(rawExtras);
    setExtras(rawExtras);
  }, [
    draft,
    draftId,
    adjustOf,
    tz,
    route.query,
    order,
    orderId,
    orderRole,
    pack?.quoteCcy,
    vatRateBpsDefault,
  ]);

  // A failure inside the collapsed step has to be visible to be fixed.
  useEffect(() => {
    if (isMoreDetailField(failure?.field)) setMoreOpen(true);
  }, [failure]);

  if (orderError) return <ErrorBanner message={orderError} />;
  if (!f)
    return (
      <div className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );
  const set = <K extends keyof TxForm>(k: K, v: TxForm[K]) => {
    setDirty(true);
    setF((s) => (s ? { ...s, [k]: v } : s));
  };
  const errFor = (field: string) =>
    failure?.field === field ? failureMessage(failure, locale) : null;
  const api: TxFormApi = { f, set, errFor, visible, required, locale };
  const stablecoins = ratesToday?.stablecoins ?? [];
  const assetCode = f.asset.trim().toUpperCase();
  const isStable = stablecoins.includes(assetCode);
  const rateQuoteCcys = pack ? packRateRequiredQuoteCcys(pack) : [];
  const rated = usesTxRate(f, stablecoins, rateQuoteCcys);
  const computedNotional =
    isDecimalInput(f.qty) && isDecimalInput(f.price)
      ? (Number(f.qty) * Number(f.price)).toFixed(2)
      : "";
  const networkSuggestions = assets?.crypto.find(
    (a) => a.code.toUpperCase() === assetCode,
  )?.networks ?? [...NETWORKS];
  const txCustomFields = shownCustomFields(pack?.customFields, "tx");
  const requiredInMore =
    required("tx.fee") ||
    required("tx.venue") ||
    txCustomFields.some((field) => customFieldRequired(field));

  function payload() {
    const mergedExtras = applyCustomExtras(
      storedExtras,
      extras,
      txCustomFields,
    );
    const keepExtras =
      Object.keys(mergedExtras).length > 0 ||
      Object.keys(storedExtras).length > 0;
    const tx = buildTxPayload(f!, {
      draftId,
      offset,
      stablecoins,
      rateQuoteCcys,
      extras: keepExtras ? mergedExtras : null,
      editing: Boolean(draftId || adjustOf),
    });
    return orderId ? { ...tx, orderId, orderRole } : tx;
  }

  async function run(action: "draft" | "post" | "adjust") {
    setBusy(true);
    setFailure(null);
    try {
      if (action === "adjust" && adjustOf) {
        const { id: _i, ...changes } = payload();
        const row = await call("tx.adjust", {
          id: adjustOf.id,
          changes,
          reason: reason || "adjustment",
        });
        const warned = packWarningText(row.packWarnings, pack, locale, t);
        if (warned) toast.warning(warned);
        allowNavigation();
        setDirty(false);
        navigate(`/transactions/${row.id}`);
      } else if (action === "draft") {
        const d = await call("tx.draft.save", { tx: payload() });
        allowNavigation();
        setDirty(false);
        navigate(`/transactions/${d.id}`);
      } else {
        const row = draftId
          ? await (async () => {
              await call("tx.draft.save", { tx: payload() });
              return call("tx.post", { id: draftId });
            })()
          : await call("tx.post", { tx: payload() });
        const warned = packWarningText(row.packWarnings, pack, locale, t);
        if (warned) toast.warning(warned);
        allowNavigation();
        setDirty(false);
        if (order) {
          navigate(`/orders/${order.meta.id}`);
          return;
        }
        navigate(`/transactions/${row.id}`);
      }
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }

  const subjectOptions = (subjects ?? []).filter((s) => !s.deletedAt);
  const primary = subjectOptions.find((s) => s.id === f.primarySubjectId);
  // Spec §5: posting needs an approved primary user (drafts and adjustments do not).
  const kycLocked =
    !adjustOf &&
    f.kind !== "internal" &&
    primary !== undefined &&
    primary.kycStatus !== "approved";
  const walletOptions = wallets ?? [];
  // Grouped so the customer's wallets and the organization's never blur.
  const counterparty = subjectOptions.find(
    (s) => s.id === f.counterpartySubjectId,
  );
  const ownedBy = (id: string | undefined) =>
    id ? walletOptions.filter((w) => w.subjectIds.includes(id)) : [];
  const taken = new Set<string>();
  const take = (items: WalletListItem[]) =>
    items.filter((w) => !taken.has(w.id) && Boolean(taken.add(w.id)));
  const walletGroups = [
    {
      key: "primary",
      label: primary?.displayName ?? "",
      items: take(ownedBy(primary?.id)),
    },
    {
      key: "counterparty",
      label: counterparty?.displayName ?? "",
      items: take(ownedBy(counterparty?.id)),
    },
    {
      key: "organization",
      label: t("wallets.owner.organization"),
      items: take(walletOptions.filter((w) => w.organization)),
    },
    {
      key: "other",
      label: t("tx.form.walletsOther"),
      items: take(walletOptions),
    },
  ].filter((group) => group.items.length > 0);
  const pickSubject = (
    k: "primarySubjectId" | "counterpartySubjectId",
    label: string,
    hint?: string,
  ) => (
    <Field
      label={label}
      htmlFor={`tf-${k}`}
      hint={hint}
      error={errFor(k)}
      className="col-span-2"
    >
      <SelectField
        id={`tf-${k}`}
        value={f[k]}
        onValueChange={(value) => set(k, value)}
        className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
        aria-invalid={Boolean(errFor(k))}
      >
        <SelectOption value="">
          {k === "primarySubjectId"
            ? t("tx.form.pickSubject")
            : t("tx.form.none")}
        </SelectOption>
        {subjectOptions.map((s: SubjectListItem) => (
          <SelectOption key={s.id} value={s.id}>
            #{s.localNo} · {s.displayName} · {enumLabel(s.kycStatus, locale)}
          </SelectOption>
        ))}
      </SelectField>
    </Field>
  );
  const pickWallet = (k: "fromWalletId" | "toWalletId", label: string) => (
    <Field
      label={label}
      htmlFor={`tf-${k}`}
      error={errFor(k)}
      className="col-span-2"
    >
      <SelectField
        id={`tf-${k}`}
        value={f[k]}
        onValueChange={(value) => {
          set(k, value);
          // A wallet on a known chain names the network unless one is set.
          const chain = walletOptions.find((w) => w.id === value)?.chain;
          if (chain && chain !== "other" && !f.network.trim())
            set("network", chain);
        }}
        className="border-input bg-background mono h-8 w-full rounded-md border px-2 text-sm"
      >
        <SelectOption value="">{t("tx.form.none")}</SelectOption>
        {walletGroups.map((group) => (
          <SelectGroup key={group.key}>
            <SelectLabel className="text-muted-foreground px-3 pt-2 pb-1 text-xs font-medium">
              {group.label}
            </SelectLabel>
            {group.items.map((w: WalletListItem) => (
              <SelectOption key={w.id} value={w.id}>
                #{w.localNo} · {w.label || w.address.slice(0, 18)} ·{" "}
                {enumLabel(w.chain, locale)}
              </SelectOption>
            ))}
          </SelectGroup>
        ))}
      </SelectField>
    </Field>
  );
  const customInput = (field: (typeof txCustomFields)[number]) => (
    <CustomFieldInput
      key={field.key}
      id={`tf-extras-${field.key}`}
      field={field}
      value={extras[field.key]}
      error={errFor(`extras.${field.key}`)}
      onChange={(value) => {
        setDirty(true);
        setExtras({ ...extras, [field.key]: value });
      }}
    />
  );

  return (
    <div className="mx-auto max-w-3xl p-6 pb-0">
      <PageHeader
        title={
          adjustOf
            ? t("tx.detail.adjustTitle")
            : draftId
              ? t("tx.detail.editDraft")
              : `${t("common.new")} · ${naming?.transaction ?? t("tx.title")}`
        }
        description={
          adjustOf ? t("tx.detail.adjustBody") : t("tx.form.postHint")
        }
      />
      <form
        className="@container space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (kycLocked) return;
          void run(adjustOf ? "adjust" : "post");
        }}
      >
        <ErrorBanner failure={failure} />
        {order ? (
          <div
            role="status"
            className="border-primary/30 bg-primary/5 rounded-md border px-3 py-2 text-sm"
          >
            <p className="font-medium">
              {t("orders.linkedFrom", { no: order.meta.localNo })} ·{" "}
              {orderRole === "sourcing"
                ? t("orders.detail.sourcing")
                : t("orders.detail.fulfilment")}
            </p>
            <p className="text-muted-foreground text-xs">
              {t("orders.linkedFromHint")}
            </p>
          </div>
        ) : null}

        <TxSection
          step={1}
          title={t("tx.form.section.who")}
          hint={t("tx.form.section.whoHint")}
          tourId="tx-kyc-gate"
        >
          {kycLocked && primary ? (
            <div className="col-span-full">
              <KycGateNotice
                subject={primary}
                onOpenUser={() => navigate(`/subjects/${primary.id}`)}
              />
            </div>
          ) : null}
          {pickSubject(
            "primarySubjectId",
            t("tx.form.primarySubject"),
            t("tx.form.primarySubjectHint"),
          )}
          {pickSubject("counterpartySubjectId", t("tx.form.counterparty"))}
          <Field
            label={t("tx.form.bookedAt")}
            htmlFor="tf-bookedAt"
            className="col-span-2"
            error={errFor("bookedAt")}
          >
            <Input
              id="tf-bookedAt"
              type="datetime-local"
              value={f.bookedAt}
              onChange={(e) => set("bookedAt", e.target.value)}
              className="num h-8"
              required
            />
          </Field>
          <Field
            label={t("tx.form.startedAt")}
            htmlFor="tf-startedAt"
            className="col-span-2"
            hint={t("tx.form.periodHint")}
            error={errFor("startedAt")}
          >
            <Input
              id="tf-startedAt"
              type="datetime-local"
              value={f.startedAt}
              max={f.endedAt || undefined}
              onChange={(e) => set("startedAt", e.target.value)}
              className="num h-8"
            />
          </Field>
          <Field
            label={t("tx.form.endedAt")}
            htmlFor="tf-endedAt"
            className="col-span-2"
            error={
              errFor("endedAt") ??
              (f.startedAt && f.endedAt && f.endedAt < f.startedAt
                ? t("tx.form.periodOrder")
                : null)
            }
          >
            <Input
              id="tf-endedAt"
              type="datetime-local"
              value={f.endedAt}
              min={f.startedAt || undefined}
              onChange={(e) => set("endedAt", e.target.value)}
              className="num h-8"
            />
          </Field>
          <Field label={t("tx.form.direction")} htmlFor="tf-direction">
            <EnumSelect
              id="tf-direction"
              value={f.direction as (typeof TX_DIRECTIONS)[number]}
              values={TX_DIRECTIONS}
              onChange={(v) => {
                if (!v) return;
                set("direction", v);
                if (v === "fee") {
                  set("qty", "0");
                  setMoreOpen(true);
                }
              }}
              locale={locale}
            />
          </Field>
          <Field label={t("tx.form.kind")} htmlFor="tf-kind">
            <EnumSelect
              id="tf-kind"
              value={f.kind as (typeof TX_KINDS)[number]}
              values={TX_KINDS}
              onChange={(v) => v && set("kind", v)}
              locale={locale}
            />
          </Field>
        </TxSection>

        <TxSection
          step={2}
          title={t("tx.form.section.what")}
          hint={t("tx.form.section.whatHint")}
        >
          <Field
            label={t("tx.form.asset")}
            htmlFor="tf-asset"
            error={errFor("asset")}
          >
            <SuggestionInput
              id="tf-asset"
              value={f.asset}
              onValueChange={(value) => set("asset", value)}
              suggestions={assets?.crypto.map((asset) => asset.code) ?? []}
              aria-label={t("tx.form.asset")}
              className="mono h-8"
              required
            />
          </Field>
          <Field
            label={t("tx.form.network")}
            htmlFor="tf-network"
            error={errFor("network")}
          >
            <SuggestionInput
              id="tf-network"
              value={f.network}
              onValueChange={(value) => set("network", value)}
              suggestions={networkSuggestions}
              formatOption={(id) => enumLabel(id, locale)}
              aria-label={t("tx.form.network")}
              className="mono h-8"
              required={f.onChain && f.direction !== "fee"}
            />
          </Field>
          <Field
            label={t("tx.form.qty")}
            htmlFor="tf-qty"
            error={errFor("qty")}
          >
            <Input
              id="tf-qty"
              inputMode="decimal"
              value={f.qty}
              onChange={(e) => set("qty", e.target.value)}
              className="num h-8"
              required
              placeholder={isStable ? "1000" : "0.015"}
              disabled={f.direction === "fee"}
            />
          </Field>
          <Field
            label={t("tx.form.quoteCcy")}
            htmlFor="tf-ccy"
            error={errFor("quoteCcy")}
          >
            <SuggestionInput
              id="tf-ccy"
              value={f.quoteCcy}
              onValueChange={(value) => set("quoteCcy", value)}
              suggestions={assets?.fiat.map((asset) => asset.code) ?? []}
              aria-label={t("tx.form.quoteCcy")}
              className="mono h-8"
              maxLength={3}
              required
            />
          </Field>
          {f.direction === "exchange" ? (
            <>
              <Field
                label={t("tx.form.assetOut")}
                htmlFor="tf-assetOut"
                error={errFor("assetOut")}
                className="col-span-2"
              >
                <Input
                  id="tf-assetOut"
                  value={f.assetOut}
                  onChange={(e) => set("assetOut", e.target.value)}
                  className="mono h-8"
                />
              </Field>
              <Field
                label={t("tx.form.qtyOut")}
                htmlFor="tf-qtyOut"
                error={errFor("qtyOut")}
                className="col-span-2"
              >
                <Input
                  id="tf-qtyOut"
                  inputMode="decimal"
                  value={f.qtyOut}
                  onChange={(e) => set("qtyOut", e.target.value)}
                  className="num h-8"
                />
              </Field>
            </>
          ) : null}
          {isStable ? <RatesBlock api={api} editableTxRate={rated} /> : null}
          {!rated ? (
            <Field
              label={t("tx.form.price")}
              htmlFor="tf-price"
              error={errFor("price")}
              className="col-span-2"
            >
              <Input
                id="tf-price"
                inputMode="decimal"
                value={f.price}
                onChange={(e) => set("price", e.target.value)}
                className="num h-8"
                placeholder="42850.00"
              />
            </Field>
          ) : null}
          {visible("tx.notionalQuote") && !rated ? (
            <Field
              label={t("tx.form.notional")}
              htmlFor="tf-notional"
              hint={t("tx.form.notionalHint")}
              className="col-span-2"
              error={errFor("notionalQuote")}
            >
              <Input
                id="tf-notional"
                inputMode="decimal"
                value={f.notionalQuote}
                onChange={(e) => set("notionalQuote", e.target.value)}
                className="num h-8"
                placeholder={computedNotional}
                required={required("tx.notionalQuote")}
              />
            </Field>
          ) : null}
        </TxSection>

        <TxSection
          step={3}
          title={t("tx.form.section.settlement")}
          hint={t("tx.form.section.settlementHint")}
        >
          {visible("tx.settlement") ? (
            <Field
              label={t("tx.form.settlement")}
              htmlFor="tf-settlement"
              error={errFor("settlement")}
              className="col-span-2"
            >
              <EnumSelect
                id="tf-settlement"
                value={f.settlement as (typeof SETTLEMENTS)[number]}
                values={SETTLEMENTS}
                onChange={(v) => v && set("settlement", v)}
                locale={locale}
              />
            </Field>
          ) : null}
          <label className="col-span-2 flex items-center gap-2 self-end pb-1.5 text-sm">
            <Checkbox
              checked={f.onChain}
              onCheckedChange={(v) => set("onChain", v === true)}
            />
            {t("tx.form.onChain")}
          </label>
          {pickWallet("fromWalletId", t("tx.form.fromWallet"))}
          {pickWallet("toWalletId", t("tx.form.toWallet"))}
          {visible("tx.txRef") ? (
            <Field
              label={t("tx.form.txRef")}
              htmlFor="tf-txRef"
              className="col-span-full"
              error={errFor("txRef")}
            >
              <Input
                id="tf-txRef"
                value={f.txRef}
                onChange={(e) => set("txRef", e.target.value)}
                className="mono h-8"
                spellCheck={false}
                required={required("tx.txRef")}
              />
            </Field>
          ) : null}
          {adjustOf || visible("tx.note") ? (
            <Field
              label={adjustOf ? t("common.reason") : t("tx.form.note")}
              htmlFor="tf-note"
              className="col-span-full"
              error={errFor("note")}
            >
              {adjustOf ? (
                <Input
                  id="tf-note"
                  value={reason}
                  onChange={(e) => {
                    setDirty(true);
                    setReason(e.target.value);
                  }}
                  className="h-8"
                  required
                />
              ) : (
                <Textarea
                  id="tf-note"
                  value={f.note}
                  onChange={(e) => set("note", e.target.value)}
                  rows={2}
                  required={required("tx.note")}
                />
              )}
            </Field>
          ) : null}
        </TxSection>

        <MoreDetails
          api={api}
          open={moreOpen || requiredInMore}
          onToggle={setMoreOpen}
          customFields={
            txCustomFields.length > 0 ? txCustomFields.map(customInput) : null
          }
        />

        <div className="bg-background/95 border-border sticky bottom-0 -mx-6 flex items-center justify-end gap-2 border-t px-6 py-3 backdrop-blur">
          <Button
            type="button"
            variant="ghost"
            onClick={() =>
              navigate(
                adjustOf
                  ? `/transactions/${adjustOf.id}`
                  : listHref("/transactions", route.query),
              )
            }
          >
            {t("common.cancel")}
          </Button>
          {!adjustOf ? (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void run("draft")}
            >
              {t("tx.form.saveDraft")}
            </Button>
          ) : null}
          <Button
            type="submit"
            disabled={busy || kycLocked || (adjustOf ? !reason.trim() : false)}
            title={
              kycLocked && primary
                ? t("kyc.gate.locked", {
                    status: enumLabel(primary.kycStatus, locale),
                  })
                : t("tx.form.postHint")
            }
          >
            {adjustOf ? t("tx.detail.adjust") : t("tx.form.post")}
          </Button>
        </div>
      </form>
    </div>
  );
}
