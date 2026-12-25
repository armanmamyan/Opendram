import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import type { TxListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import {
  localUserName,
  NETWORKS,
  packRateRequiredQuoteCcys,
} from "@apollo/engine/schema";
import {
  calculateDeal,
  dealDefaultVatRateBps,
  type DealIssue,
} from "@apollo/engine/deal";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../../components/PageHeader";
import { ErrorBanner, failureOf, useLocale } from "../../../components/bits";
import { Checkbox } from "../../../components/controls";
import {
  applyCustomExtras,
  CustomFieldInput,
  packWarningText,
  shownCustomFields,
} from "../../../components/pack";
import { exportSavedToast } from "../../../components/exports";
import { call, failureMessage } from "../../../lib/casp";
import { useApp, useOp } from "../../../lib/store";
import { useNavigationGuard, useRouter } from "../../../lib/router";
import { listHref } from "../../../lib/workspace-href";
import { fromInputDateTime, offsetForTimezone } from "../../../lib/format";
import { enumLabel } from "../../../i18n";
import { SubjectFormDialog } from "../../Subjects";
import { DealCharges } from "./DealCharges";
import { DealMore } from "./DealMore";
import { DealMovements } from "./DealMovements";
import { DealParties } from "./DealParties";
import { DealSettlement } from "./DealSettlement";
import { DealSummary, type SummaryBlocker } from "./DealSummary";
import { DealSummaryCompact } from "./DealSummaryCompact";
import { DealTerms } from "./DealTerms";
import type { RefRateInfo } from "./MovementRow";
import {
  applyOrderPrefill,
  dealFormFrom,
  fieldDomId,
  formFieldOf,
  newDealForm,
  rememberOperatorName,
  rememberedOperatorName,
  switchType,
  toDeal,
  type DealFormApi,
  type DealFormState,
  type MovementForm,
  type OperatorMode,
} from "./deal-form";
import { fieldLabel, issueMessage, ledgerRuleIssues } from "./deal-issues";
import { packDealCcy } from "./deal-ccy";
import { dealPrefillFromOrder } from "./order-prefill";

/**
 * The customer transaction form (Buy, Sell, Exchange, Consultancy): new,
 * draft edit and (via `adjustOf`) adjustment of a posted deal row. Totals are
 * calculateDeal's, the same function the engine runs on save and posting.
 */
export function DealForm({
  draftId,
  adjustOf,
}: {
  draftId?: string;
  adjustOf?: TxListItem;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { vault, pack, workspace } = useApp();
  const { navigate, route } = useRouter();
  const tz = vault?.timezone ?? pack?.timezone ?? "UTC";
  const offset = useMemo(() => offsetForTimezone(tz), [tz]);
  const visible = (key: string) => pack?.fields[key]?.visible ?? true;
  const required = (key: string) => pack?.fields[key]?.required ?? false;

  const { data: draft, error: draftError } = useOp(
    async () => (draftId ? call("tx.get", { id: draftId }) : null),
    [draftId],
  );
  const orderId = adjustOf
    ? null
    : draftId
      ? (draft?.orderId ?? null)
      : route.query.get("order");
  const { data: order, error: orderError } = useOp(
    async () => (orderId ? call("order.get", { id: orderId }) : null),
    [orderId],
  );
  const orderOperatorId = order?.meta.operatorId ?? null;
  // Remote workspace: pick the operator among active members (the queue
  // lists them for every role). Local vault: the vault's own account.
  const remote = Boolean(workspace);
  const localUser = remote ? null : (vault?.localUser ?? null);
  const operatorMode: OperatorMode = remote
    ? "pick"
    : localUser
      ? "fixed"
      : "guest";
  const { data: queue } = useOp(
    async () => (remote ? call("order.queue", {}) : null),
    [remote],
  );
  const { data: subjects } = useOp(
    () => call("subject.list", { status: "all" }),
    [],
  );
  const { data: wallets } = useOp(() => call("wallet.list", {}), []);
  const { data: assets } = useOp(() => call("assets.get"), []);
  const { data: ratesToday } = useOp(() => call("rates.today"), []);

  const [f, setF] = useState<DealFormState | null>(null);
  const [dirty, setDirty] = useState(false);
  const allowNavigation = useNavigationGuard(dirty);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [failureValue, setFailureValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [reason, setReason] = useState("");
  const [extras, setExtras] = useState<Record<string, unknown>>({});
  const [storedExtras, setStoredExtras] = useState<Record<string, unknown>>({});
  const [creating, setCreating] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const operatorDone = useRef(false);
  const tRef = useRef(t);
  tRef.current = t;

  // Build the form once its sources are in; later engine refreshes keep edits.
  useEffect(() => {
    if (f) return;
    if (draftId && !draft) return;
    if (orderId && !order) return;
    const src = adjustOf ?? (draft && "isDraft" in draft ? draft : null);
    let next = src?.deal
      ? dealFormFrom({ ...src, deal: src.deal }, { newId: false })
      : newDealForm({
          tz,
          customerId: route.query.get("subject"),
          valuationCcy: packDealCcy(pack),
        });
    if (order && !src) {
      const prefill = dealPrefillFromOrder(order.meta, packDealCcy(pack));
      if (prefill) next = applyOrderPrefill(next, prefill, tz);
      next = {
        ...next,
        note: tRef.current("tx.form.noteDelivery", { no: order.meta.localNo }),
      };
    }
    setF(next);
    const raw = src?.extras ?? {};
    setStoredExtras(raw);
    setExtras(raw);
  }, [f, draft, draftId, adjustOf, order, orderId, tz, pack, route.query]);

  // Operator. Workspace: the order's assignee when still a member, else the
  // signed-in member; a saved deal keeps its member (or, when adjusting, a
  // former one). Local: the vault's account, else the guest's remembered name.
  useEffect(() => {
    if (!f || operatorDone.current) return;
    if (remote) {
      if (!queue) return;
      operatorDone.current = true;
      const isMember = (id: string | null) =>
        Boolean(id) && queue.operators.some((o) => o.id === id);
      if (f.operatorId && (isMember(f.operatorId) || adjustOf)) return;
      const id = isMember(orderOperatorId) ? orderOperatorId! : queue.me;
      const name =
        queue.operators.find((o) => o.id === id)?.name ??
        workspace?.profile.email ??
        "";
      setF((s) => (s ? { ...s, operatorId: id, operatorName: name } : s));
      return;
    }
    operatorDone.current = true;
    if (f.operatorName) return;
    const name = localUser
      ? localUserName(localUser)
      : rememberedOperatorName();
    setF((s) => (s ? { ...s, operatorId: null, operatorName: name } : s));
  }, [f, remote, queue, orderOperatorId, adjustOf, localUser, workspace]);

  const operatorOptions = useMemo(() => {
    const members = queue?.operators ?? [];
    if (!f?.operatorId || members.some((o) => o.id === f.operatorId))
      return members;
    return [
      ...members,
      {
        id: f.operatorId,
        name: t("deal.operatorFormer", {
          name: f.operatorName || f.operatorId,
        }),
      },
    ];
  }, [queue, f?.operatorId, f?.operatorName, t]);

  const defaultVatRateBps = dealDefaultVatRateBps(pack ?? "");
  const model = useMemo(() => {
    if (!f) return null;
    const { deal, invalid } = toDeal(f, offset);
    const calc = calculateDeal(deal, { defaultVatRateBps });
    const issues: DealIssue[] = [
      ...(f.customerId
        ? []
        : [
            {
              code: "REQUIRED" as const,
              field: "customer",
              detail: "customer",
            },
          ]),
      ...invalid,
      ...calc.issues.filter((i) => !invalid.some((x) => x.field === i.field)),
    ];
    return { deal, calc, issues };
  }, [f, offset, defaultVatRateBps]);

  const date = f?.bookedAt.slice(0, 10) ?? "";
  const stablecoins = ratesToday?.stablecoins ?? [];
  const rowAssets = f
    ? [...f.gives, ...f.receives].map((m) => m.asset.trim().toUpperCase())
    : [];
  const stableAssets = [...new Set(rowAssets)]
    .filter((a) => stablecoins.includes(a))
    .sort();
  const { data: refRates } = useOp(
    async () =>
      Object.fromEntries(
        await Promise.all(
          stableAssets.map(
            async (asset) =>
              [asset, await call("rates.lookup", { date, asset })] as const,
          ),
        ),
      ),
    [date, stableAssets.join(",")],
  );

  if (draftError || orderError)
    return (
      <div className="p-6">
        <ErrorBanner message={draftError ?? orderError} />
      </div>
    );
  if (!f || !model)
    return (
      <div className="text-muted-foreground p-6 text-sm">
        {t("common.loading")}
      </div>
    );

  const { calc } = model;
  // Stablecoins whose reference rate is missing for the booking date (posting
  // needs one on buys and sells in the pack's rate currencies); unknown until every lookup is in.
  const missingRates =
    refRates && stableAssets.every((a) => a in refRates)
      ? new Set(stableAssets.filter((a) => !refRates[a]?.entry))
      : null;
  const ruleIssues = ledgerRuleIssues(calc.deal, calc.totals, {
    pack: pack ?? { id: "", quoteCcy: "USD", rules: undefined },
    missingRates,
  }).filter((r) => !model.issues.some((i) => i.field === r.field));
  const issues: DealIssue[] = [...model.issues, ...ruleIssues];
  const set = <K extends keyof DealFormState>(k: K, v: DealFormState[K]) => {
    setDirty(true);
    setF((s) => (s ? { ...s, [k]: v } : s));
  };
  const update = (fn: (s: DealFormState) => DealFormState) => {
    setDirty(true);
    setF((s) => (s ? fn(s) : s));
  };
  const failedField = formFieldOf(failure?.field);
  // What a field held, so an engine error clears once the field changes.
  const valueAt = (path: string | null): string => {
    if (!path) return "";
    if (path === "customer") return f.customerId;
    if (path.startsWith("extras."))
      return JSON.stringify(extras[path.slice("extras.".length)] ?? null);
    if (path === "deal" || path.startsWith("deal.")) {
      let v: unknown = model.deal;
      for (const seg of path.split(".").slice(1))
        v =
          v && typeof v === "object"
            ? (v as Record<string, unknown>)[seg]
            : undefined;
      return JSON.stringify(v ?? null);
    }
    return JSON.stringify(
      (f as unknown as Record<string, unknown>)[path] ?? null,
    );
  };
  const liveFailure =
    failure && valueAt(failedField) === failureValue ? failure : null;
  const errFor = (...paths: string[]): string | null => {
    for (const path of paths) {
      if (liveFailure && failedField === path)
        return failureMessage(liveFailure, locale);
      const issue = issues.find(
        (i) => i.field === path && (showAll || i.code === "VALIDATION"),
      );
      if (issue) return issueMessage(issue, t, pack, locale);
    }
    return null;
  };
  const api: DealFormApi = { f, set, update, errFor, calc, locale };

  const subjectList = (subjects ?? []).filter((s) => !s.deletedAt);
  const customer = subjectList.find((s) => s.id === f.customerId);
  const kycLocked =
    !adjustOf && customer !== undefined && customer.kycStatus !== "approved";
  const walletList = wallets ?? [];
  const customerWallets = f.customerId
    ? walletList.filter(
        (w) => !w.organization && w.subjectIds.includes(f.customerId),
      )
    : [];
  const orgWallets = walletList.filter((w) => w.organization);
  const companyAccounts = vault?.org.companyAccounts ?? [];
  const assetCodes = assets?.crypto.map((a) => a.code) ?? [];
  const networksFor = (asset: string) =>
    assets?.crypto.find(
      (a) => a.code.toUpperCase() === asset.trim().toUpperCase(),
    )?.networks ?? [...NETWORKS];
  const rateQuoteCcys = pack ? packRateRequiredQuoteCcys(pack) : [];
  const refRateFor = (row: MovementForm): RefRateInfo => {
    const asset = row.asset.trim().toUpperCase();
    if (!stablecoins.includes(asset)) return null;
    const found = refRates?.[asset];
    if (!found) return null;
    if (found.entry)
      return {
        kind: "rate",
        rate: found.entry.rate,
        date: found.entry.date,
        stale: found.stale,
      };
    return {
      kind: "missing",
      required:
        rateQuoteCcys.includes(f.valuationCcy.toUpperCase()) &&
        (f.type === "buy" || f.type === "sell"),
    };
  };
  const txCustomFields = shownCustomFields(pack?.customFields, "tx");
  const blockers: SummaryBlocker[] = issues.map((i) => ({
    path: i.field,
    message: `${fieldLabel(i.field, t)}: ${issueMessage(i, t, pack, locale)}`,
  }));

  const jump = (path: string) => {
    const el = document.getElementById(fieldDomId(path));
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.focus();
  };

  function payload() {
    const mergedExtras = applyCustomExtras(
      storedExtras,
      extras,
      txCustomFields,
    );
    const keepExtras =
      Object.keys(mergedExtras).length > 0 ||
      Object.keys(storedExtras).length > 0;
    return {
      id: f!.txId,
      bookedAt: fromInputDateTime(f!.bookedAt, offset),
      endedAt: f!.endedAt ? fromInputDateTime(f!.endedAt, offset) : null,
      primarySubjectId: f!.customerId || null,
      note: f!.note,
      txRef: f!.txRef.trim(),
      ...(f!.venue ? { venue: f!.venue } : {}),
      ...(required("tx.fee")
        ? { fee: f!.fee.trim() || null, feeCcy: f!.valuationCcy }
        : {}),
      ...(keepExtras ? { extras: mergedExtras } : {}),
      ...(orderId ? { orderId, orderRole: "fulfil" as const } : {}),
      deal: model!.deal,
    };
  }

  const fail = (err: unknown) => {
    const fl = failureOf(err);
    setFailure(fl);
    setFailureValue(valueAt(formFieldOf(fl?.field)));
    setErrorText(fl ? null : err instanceof Error ? err.message : String(err));
    setShowAll(true);
    const path = formFieldOf(fl?.field);
    if (path) requestAnimationFrame(() => jump(path));
  };
  const done = () => {
    allowNavigation();
    setDirty(false);
    if (operatorMode === "guest") rememberOperatorName(f.operatorName);
  };

  async function saveDraft() {
    setBusy(true);
    setFailure(null);
    setErrorText(null);
    try {
      const d = await call("tx.draft.save", { tx: payload() });
      done();
      navigate(`/transactions/${d.id}`);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function create(exportPdf: boolean) {
    if (busy) return;
    if (blockers.length > 0) {
      setShowAll(true);
      jump(blockers[0]!.path);
      return;
    }
    setBusy(true);
    setFailure(null);
    setErrorText(null);
    let row: TxListItem;
    let warned: string | null;
    try {
      const posted = await call("tx.post", { tx: payload() });
      row = posted;
      warned = packWarningText(posted.packWarnings, pack, locale, t);
    } catch (err) {
      setBusy(false);
      // The id is fixed when the form opens, so a retry after a lost reply
      // lands on the row that was booked instead of booking a second one.
      if (failureOf(err)?.code === "TX_ALREADY_POSTED") {
        done();
        toast.info(t("deal.alreadyPosted"));
        navigate(`/transactions/${f!.txId}`);
        return;
      }
      fail(err);
      return;
    }
    done();
    if (warned) toast.warning(warned);
    if (f!.signed) {
      try {
        await call("tx.signature.set", { txId: row.id, signed: true });
      } catch {
        toast.warning(t("deal.signedFailed"));
      }
    }
    if (exportPdf) {
      try {
        const r = await call("export.instructionPdf", {
          txId: row.id,
          language: "hy",
        });
        exportSavedToast(t, r.path);
      } catch {
        setBusy(false);
        navigate(`/transactions/${row.id}?export=failed`);
        return;
      }
    }
    setBusy(false);
    navigate(
      order && !exportPdf
        ? `/orders/${order.meta.id}`
        : `/transactions/${row.id}`,
    );
  }

  async function adjust() {
    if (!adjustOf || busy) return;
    if (blockers.length > 0) {
      setShowAll(true);
      jump(blockers[0]!.path);
      return;
    }
    setBusy(true);
    setFailure(null);
    setErrorText(null);
    try {
      const {
        id: _id,
        orderId: _o,
        orderRole: _r,
        ...changes
      } = payload() as ReturnType<typeof payload> & {
        orderId?: string;
        orderRole?: string;
      };
      const row = await call("tx.adjust", {
        id: adjustOf.id,
        changes,
        reason: reason.trim(),
      });
      const warned = packWarningText(row.packWarnings, pack, locale, t);
      if (warned) toast.warning(warned);
      done();
      navigate(`/transactions/${row.id}`);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const customInput = (field: (typeof txCustomFields)[number]) => (
    <CustomFieldInput
      key={field.key}
      id={fieldDomId(`extras.${field.key}`)}
      field={field}
      value={extras[field.key]}
      error={errFor(`extras.${field.key}`)}
      onChange={(value) => {
        setDirty(true);
        setExtras({ ...extras, [field.key]: value });
      }}
    />
  );

  const fresh = !draftId && !adjustOf && !orderId;
  const lockTitle =
    kycLocked && customer
      ? t("kyc.gate.locked", { status: enumLabel(customer.kycStatus, locale) })
      : undefined;
  const summary = (
    <DealSummary
      deal={calc.deal}
      totals={calc.totals}
      blockers={blockers}
      onJump={jump}
    />
  );

  return (
    <div className="@container/deal mx-auto max-w-6xl p-6 pb-0">
      <PageHeader
        title={
          adjustOf
            ? t("tx.detail.adjustTitle")
            : draftId
              ? t("tx.detail.editDraft")
              : t("deal.title")
        }
        description={
          adjustOf ? t("tx.detail.adjustBody") : t("deal.description")
        }
        actions={
          fresh ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => navigate("/transactions/new?ledger=1")}
              title={t("deal.otherEntryHint")}
            >
              {t("deal.otherEntry")}
            </Button>
          ) : null
        }
      />
      <div className="grid gap-6 @4xl/deal:grid-cols-[minmax(0,1fr)_19rem]">
        <form
          className="@container min-w-0 space-y-4"
          noValidate
          onSubmit={(e) => e.preventDefault()}
          aria-label={t("deal.title")}
        >
          <ErrorBanner failure={liveFailure} message={errorText} />
          {order ? (
            <div
              role="status"
              className="border-primary/30 bg-primary/5 rounded-md border px-3 py-2 text-sm"
            >
              <p className="font-medium">
                {t("orders.linkedFrom", { no: order.meta.localNo })} ·{" "}
                {t("orders.detail.fulfilment")}
              </p>
              <p className="text-muted-foreground text-xs">
                {t("orders.linkedFromHint")}
              </p>
            </div>
          ) : null}
          <DealParties
            api={api}
            subjects={subjectList}
            operatorMode={operatorMode}
            operatorOptions={operatorOptions}
            onOperatorPick={(id) => {
              const pick = queue?.operators.find((o) => o.id === id);
              if (pick)
                update((s) => ({
                  ...s,
                  operatorId: pick.id,
                  operatorName: pick.name,
                }));
            }}
            kycLocked={kycLocked}
            onCreateCustomer={() => setCreating(true)}
          />
          <DealTerms
            api={api}
            lockType={Boolean(adjustOf)}
            onType={(type) => update((s) => switchType(s, type))}
            valuationCcys={pack?.rules?.economics?.valuationCcys}
          />
          <DealMovements
            api={api}
            assetCodes={assetCodes}
            networksFor={networksFor}
            customerWallets={customerWallets}
            orgWallets={orgWallets}
            companyAccounts={companyAccounts}
            refRateFor={refRateFor}
          />
          <DealCharges api={api} defaultVatRateBps={defaultVatRateBps} />
          <DealSettlement api={api} companyAccounts={companyAccounts} />
          <DealMore
            api={api}
            visible={visible}
            required={required}
            customFields={
              txCustomFields.length > 0 ? txCustomFields.map(customInput) : null
            }
            adjustReason={
              adjustOf
                ? {
                    value: reason,
                    onChange: (v) => {
                      setDirty(true);
                      setReason(v);
                    },
                  }
                : null
            }
          />
        </form>
        <aside className="hidden min-w-0 @4xl/deal:block">
          <div className="sticky top-4">{summary}</div>
        </aside>
      </div>

      <div className="bg-background/95 border-border sticky bottom-0 z-10 -mx-6 mt-4 border-t backdrop-blur">
        {summaryOpen ? (
          <div
            id="deal-summary-panel"
            className="max-h-[50vh] overflow-auto px-6 pt-3 @4xl/deal:hidden"
          >
            {summary}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-6 py-3">
          <div className="@4xl/deal:hidden">
            <DealSummaryCompact
              type={f.type}
              ccy={f.valuationCcy}
              totals={calc.totals}
              blockerCount={blockers.length}
              open={summaryOpen}
              onToggle={() => setSummaryOpen((o) => !o)}
              controls="deal-summary-panel"
            />
          </div>
          {!adjustOf ? (
            <div
              className="flex items-center gap-2 text-sm"
              title={t("deal.signedHint")}
            >
              <Checkbox
                id="deal-signed"
                checked={f.signed}
                onCheckedChange={(v) => set("signed", v === true)}
                aria-labelledby="deal-signed-label"
                aria-describedby="deal-signed-hint"
              />
              <label id="deal-signed-label" htmlFor="deal-signed">
                {t("deal.signed")}
              </label>
              <span id="deal-signed-hint" className="sr-only">
                {t("deal.signedHint")}
              </span>
            </div>
          ) : null}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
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
            {adjustOf ? (
              <Button
                type="button"
                disabled={busy || !reason.trim()}
                onClick={() => void adjust()}
              >
                {t("tx.detail.adjust")}
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void saveDraft()}
                >
                  {t("tx.form.saveDraft")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || kycLocked}
                  title={lockTitle}
                  onClick={() => void create(true)}
                >
                  {t("deal.createExport")}
                </Button>
                <Button
                  type="button"
                  disabled={busy || kycLocked}
                  title={lockTitle ?? t("deal.createHint")}
                  onClick={() => void create(false)}
                >
                  {t("deal.create")}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
      <SubjectFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(s) => set("customerId", s.id)}
      />
    </div>
  );
}
