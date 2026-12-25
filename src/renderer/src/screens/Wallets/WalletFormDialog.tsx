import {
  RecordDialog,
  RecordDialogContent,
  RecordDialogCancel,
} from "../../components/RecordDialog";
import { Input, SelectField, SelectOption } from "../../components/controls";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import {
  ADDRESS_TYPES,
  CHAINS,
  RISK_LEVELS,
  WALLET_STATUSES,
  type Wallet,
} from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import {
  applyCustomExtras,
  CustomFieldInput,
  shownCustomFields,
} from "../../components/pack";
import {
  EnumSelect,
  ErrorBanner,
  Field,
  failureOf,
  useLocale,
} from "../../components/bits";

type WalletForm = Partial<
  Pick<
    Wallet,
    | "chain"
    | "network"
    | "address"
    | "addressType"
    | "label"
    | "status"
    | "risk"
    | "organization"
  >
>;

/**
 * One form for both kinds of wallet. The owner is asked first, so an
 * organization wallet and a customer wallet never look like the same record.
 */
export function WalletFormDialog({
  open,
  onOpenChange,
  existing,
  defaultOwner = "organization",
  subject,
  linkedCount = 0,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing?: Wallet;
  /** Owner preselected for a new wallet. */
  defaultOwner?: "organization" | "customer";
  /** Opened from a customer page: the new wallet is attached to them. */
  subject?: { id: string; name: string };
  /** Customers attached to `existing`; it cannot become an organization wallet while any are. */
  linkedCount?: number;
  onSaved: (w: Wallet) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { pack } = useApp();
  const [dirty, setDirty] = useState(false);
  const [busy, startTransition] = useTransition();
  const [f, setF] = useState<WalletForm & { rev?: number }>({});
  const [subjectId, setSubjectId] = useState("");
  const [extras, setExtras] = useState<Record<string, unknown>>({});
  const [storedExtras, setStoredExtras] = useState<Record<string, unknown>>({});
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const organization = f.organization ?? false;
  const pickCustomer = open && !existing && !subject && !organization;
  const { data: subjects } = useOp(
    async () => (pickCustomer ? call("subject.list", {}) : null),
    [pickCustomer],
  );
  useEffect(() => {
    if (!open) {
      setDirty(false);
      return;
    }
    if (!dirty) {
      setFailure(null);
      setSubjectId(subject?.id ?? "");
      setStoredExtras(existing?.extras ?? {});
      setExtras(existing?.extras ?? {});
      setF(
        existing
          ? { ...existing }
          : {
              chain: "bitcoin",
              network: "mainnet",
              addressType: "unknown",
              status: "active",
              risk: "medium",
              label: "",
              address: "",
              organization: subject ? false : defaultOwner === "organization",
            },
      );
    }
  }, [open, dirty, existing, defaultOwner, subject]);
  const set = <K extends keyof WalletForm>(k: K, v: WalletForm[K]) => {
    setDirty(true);
    setF((s) => ({ ...s, [k]: v }));
  };
  const errFor = (field: string) =>
    failure?.field === field ? failureMessage(failure, locale) : null;
  const customFields = shownCustomFields(pack?.customFields, "wallet");
  async function submit() {
    setFailure(null);
    try {
      const mergedExtras = applyCustomExtras(
        storedExtras,
        extras,
        customFields,
      );
      const keepExtras =
        Object.keys(mergedExtras).length > 0 ||
        Object.keys(storedExtras).length > 0;
      const rec = await call("wallet.upsert", {
        wallet: {
          ...f,
          id: existing?.id,
          ...(keepExtras ? { extras: mergedExtras } : {}),
        },
        expectedRevision: f.rev,
      });
      if (!existing && !organization && subjectId)
        await call("link.subjectWallet.set", {
          subjectId,
          walletId: rec.meta.id,
          role: "owner",
        });
      onOpenChange(false);
      onSaved(rec.meta);
    } catch (err) {
      setFailure(failureOf(err));
    }
  }
  const owners = [
    ["organization", true],
    ["customer", false],
  ] as const;
  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? existing.label || existing.address
              : subject
                ? `${t("wallets.new")} · ${subject.name}`
                : t("wallets.new")}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(submit);
          }}
        >
          {dirty && existing && existing.rev !== f.rev ? (
            <ErrorBanner message={t("workspace.recordConflict")} />
          ) : (
            <ErrorBanner failure={failure} />
          )}
          {subject ? null : (
            <Field
              label={t("wallets.form.owner")}
              hint={
                linkedCount > 0
                  ? t("wallets.form.ownerLocked")
                  : organization
                    ? t("wallets.form.ownerOrganizationHint")
                    : t("wallets.form.ownerCustomerHint")
              }
              error={errFor("organization")}
            >
              <div>
                <div
                  className="theme-options"
                  role="radiogroup"
                  aria-label={t("wallets.form.owner")}
                >
                  {owners.map(([key, value]) => (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={organization === value}
                      aria-pressed={organization === value}
                      disabled={value && linkedCount > 0}
                      className="disabled:cursor-not-allowed disabled:opacity-50"
                      onClick={() => set("organization", value)}
                    >
                      {t(`wallets.owner.${key}.one`)}
                    </button>
                  ))}
                </div>
              </div>
            </Field>
          )}
          {pickCustomer ? (
            <Field
              label={t("wallets.form.customer")}
              htmlFor="wf-customer"
              hint={t("wallets.form.customerHint")}
            >
              <SelectField
                id="wf-customer"
                value={subjectId}
                onValueChange={(value) => {
                  setDirty(true);
                  setSubjectId(value);
                }}
                className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
              >
                <SelectOption value="">
                  {t("wallets.form.customerLater")}
                </SelectOption>
                {(subjects ?? []).map((s) => (
                  <SelectOption key={s.id} value={s.id}>
                    #{s.localNo} · {s.displayName}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("wallets.form.chain")} htmlFor="wf-chain">
              <EnumSelect
                id="wf-chain"
                value={f.chain ?? "bitcoin"}
                values={CHAINS}
                onChange={(v) => v && set("chain", v)}
                locale={locale}
              />
            </Field>
            <Field label={t("wallets.form.network")} htmlFor="wf-network">
              <Input
                id="wf-network"
                value={f.network ?? "mainnet"}
                onChange={(e) => set("network", e.target.value)}
                className="h-8"
              />
            </Field>
          </div>
          <Field
            label={t("wallets.form.address")}
            htmlFor="wf-address"
            hint={t("wallets.form.addressHint")}
            error={errFor("address")}
          >
            <Input
              id="wf-address"
              value={f.address ?? ""}
              onChange={(e) => set("address", e.target.value)}
              className="mono h-8"
              required
              autoFocus={!existing}
              spellCheck={false}
            />
          </Field>
          <Field label={t("wallets.form.label")} htmlFor="wf-label">
            <Input
              id="wf-label"
              value={f.label ?? ""}
              onChange={(e) => set("label", e.target.value)}
              className="h-8"
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label={t("wallets.form.addressType")} htmlFor="wf-type">
              <EnumSelect
                id="wf-type"
                value={f.addressType ?? "unknown"}
                values={ADDRESS_TYPES}
                onChange={(v) => v && set("addressType", v)}
                locale={locale}
              />
            </Field>
            <Field label={t("common.risk")} htmlFor="wf-risk">
              <EnumSelect
                id="wf-risk"
                value={f.risk ?? "medium"}
                values={RISK_LEVELS}
                onChange={(v) => v && set("risk", v)}
                locale={locale}
              />
            </Field>
            <Field label={t("common.status")} htmlFor="wf-status">
              <EnumSelect
                id="wf-status"
                value={f.status ?? "active"}
                values={WALLET_STATUSES}
                onChange={(v) => v && set("status", v)}
                locale={locale}
              />
            </Field>
          </div>
          {customFields.length > 0 ? (
            <div className="grid grid-cols-2 gap-3">
              {customFields.map((field) => (
                <CustomFieldInput
                  key={field.key}
                  id={`wf-extras-${field.key}`}
                  field={field}
                  value={extras[field.key]}
                  error={errFor(`extras.${field.key}`)}
                  onChange={(value) => {
                    setDirty(true);
                    setExtras((s) => ({ ...s, [field.key]: value }));
                  }}
                />
              ))}
            </div>
          ) : null}
          <DialogFooter>
            <RecordDialogCancel />
            <Button type="submit" disabled={busy}>
              {busy
                ? t("common.loading")
                : existing
                  ? t("common.save")
                  : t("wallets.new")}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
