import { useI18n } from "@apollo/kit";
import type { WalletListItem } from "@apollo/engine";
import type { CompanyAccount } from "@apollo/engine/schema";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Input,
  SelectField,
  SelectOption,
  SuggestionInput,
} from "../../../components/controls";
import { enumLabel } from "../../../i18n";
import { fmtDate } from "../../../lib/format";
import { useRefRateText } from "../../../lib/useRefRateText";
import { DealChoice } from "./DealChoice";
import { DealField } from "./DealField";
import { fmtDealMoney } from "./deal-format";
import {
  destinationKinds,
  fieldA11y,
  fieldDomId,
  type DealFormApi,
  type DealSide,
  type MovementForm,
} from "./deal-form";

export type RefRateInfo =
  | { kind: "rate"; rate: string; date: string; stale: boolean }
  | { kind: "missing"; required: boolean }
  | null;

/** One crypto movement: what, how much, at what rate, and where it settles. */
export function MovementRow({
  api,
  side,
  index,
  row,
  valueMinor,
  refRate,
  assetCodes,
  networksFor,
  customerWallets,
  orgWallets,
  companyAccounts,
  canRemove,
  onChange,
  onRemove,
}: {
  api: DealFormApi;
  side: DealSide;
  index: number;
  row: MovementForm;
  valueMinor: number | null | undefined;
  refRate: RefRateInfo;
  assetCodes: string[];
  networksFor: (asset: string) => string[];
  customerWallets: WalletListItem[];
  orgWallets: WalletListItem[];
  companyAccounts: CompanyAccount[];
  canRemove: boolean;
  onChange: (row: MovementForm) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const { f, errFor, locale } = api;
  const rateText = useRefRateText();
  const at = `deal.${side}.${index}`;
  const p = (k: string) => `${at}.${k}`;
  const put = <K extends keyof MovementForm>(k: K, v: MovementForm[K]) =>
    onChange({ ...row, [k]: v });
  const n = index + 1;
  const sideLabel = side === "gives" ? t("deal.gives") : t("deal.receives");
  const err = {
    asset: errFor(p("asset")),
    network: errFor(p("network")),
    qty: errFor(p("qty")),
    rate: errFor(p("rate")),
    kind: errFor(p("destination.kind"), p("destination")),
    wallet: errFor(p("destination.walletId"), p("destination.address")),
    account: errFor(p("destination.accountRef")),
    source: errFor(p("sourceWalletId")),
  };
  const wallet = row.destKind.endsWith("_wallet");
  const wallets =
    row.destKind === "company_wallet" ? orgWallets : customerWallets;
  const walletLabel = (w: WalletListItem) =>
    `#${w.localNo} · ${w.label || w.address.slice(0, 18)} · ${enumLabel(w.chain, locale)}`;
  const chosen = wallets.find((w) => w.id === row.walletId);
  const company = row.destKind === "company_account";
  return (
    <fieldset
      className="border-border col-span-full grid min-w-0 grid-cols-2 gap-3 rounded-md border p-3 @xl:grid-cols-4"
      aria-label={`${sideLabel} · ${t("deal.row", { n })}`}
    >
      <div className="col-span-full flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs font-medium">
          {t("deal.row", { n })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2"
          disabled={!canRemove}
          aria-label={t("deal.removeRow", { n })}
          title={t("deal.removeRow", { n })}
          onClick={onRemove}
        >
          <Trash2 className="size-3.5" aria-hidden />
        </Button>
      </div>
      <DealField label={t("deal.asset")} path={p("asset")} error={err.asset}>
        <SuggestionInput
          {...fieldA11y(p("asset"), err.asset)}
          value={row.asset}
          onValueChange={(v) => put("asset", v)}
          suggestions={assetCodes}
          aria-label={t("deal.asset")}
          className="mono h-8"
          spellCheck={false}
        />
      </DealField>
      <DealField
        label={t("deal.network")}
        path={p("network")}
        error={err.network}
      >
        <SuggestionInput
          {...fieldA11y(p("network"), err.network)}
          value={row.network}
          onValueChange={(v) => put("network", v)}
          suggestions={networksFor(row.asset)}
          formatOption={(id) => enumLabel(id, locale)}
          aria-label={t("deal.network")}
          className="mono h-8"
          spellCheck={false}
        />
      </DealField>
      <DealField label={t("deal.qty")} path={p("qty")} error={err.qty}>
        <Input
          {...fieldA11y(p("qty"), err.qty)}
          inputMode="decimal"
          value={row.qty}
          onChange={(e) => put("qty", e.target.value)}
          className="num h-8"
          placeholder="0.00"
        />
      </DealField>
      <DealField
        label={t("deal.rate", { ccy: f.valuationCcy })}
        path={p("rate")}
        error={err.rate}
        hint={
          refRate?.kind === "rate" ? (
            <span className="num">
              {rateText(refRate.stale ? "deal.refRateStale" : "deal.refRate", {
                rate: refRate.rate,
                date: fmtDate(refRate.date, locale),
              })}
            </span>
          ) : refRate?.kind === "missing" ? (
            <span
              className={refRate.required ? "text-warning-text" : undefined}
            >
              {rateText("deal.refRateMissing", {
                asset: row.asset.toUpperCase(),
              })}
            </span>
          ) : null
        }
      >
        <Input
          {...fieldA11y(p("rate"), err.rate)}
          inputMode="decimal"
          value={row.rate}
          onChange={(e) => put("rate", e.target.value)}
          className="num h-8"
          placeholder="0.00"
        />
      </DealField>
      <div className="col-span-full flex items-baseline justify-between gap-2 border-t border-dashed pt-2 text-sm">
        <span className="text-muted-foreground text-xs">{t("deal.value")}</span>
        <output
          className="num font-medium"
          htmlFor={`${fieldDomId(p("qty"))} ${fieldDomId(p("rate"))}`}
        >
          {fmtDealMoney(valueMinor ?? 0, f.valuationCcy)}
        </output>
      </div>
      <DealField
        label={t("deal.destination")}
        path={p("destination.kind")}
        error={err.kind}
        className="col-span-2"
      >
        <DealChoice
          id={fieldDomId(p("destination.kind"))}
          label={`${t("deal.destination")} · ${t("deal.row", { n })}`}
          value={row.destKind}
          options={destinationKinds(side).map((k) => ({
            value: k,
            label: enumLabel(k, locale),
          }))}
          onChange={(k) =>
            onChange({
              ...row,
              destKind: k,
              walletId: "",
              address: "",
              accountRef: "",
            })
          }
        />
      </DealField>
      {wallet ? (
        <DealField
          label={t("deal.destWallet")}
          path={p("destination.walletId")}
          error={err.wallet}
          hint={
            chosen ? (
              <span className="mono break-all">{chosen.address}</span>
            ) : null
          }
          className="col-span-2"
        >
          <SelectField
            {...fieldA11y(p("destination.walletId"), err.wallet)}
            value={row.walletId}
            onValueChange={(v) => {
              const w = wallets.find((x) => x.id === v);
              onChange({
                ...row,
                walletId: v,
                address: "",
                // A wallet on a known chain names the network unless one is set.
                network:
                  row.network.trim() || !w || w.chain === "other"
                    ? row.network
                    : w.chain,
              });
            }}
            className="border-input bg-background mono h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="">{t("deal.destEnterAddress")}</SelectOption>
            {wallets.map((w) => (
              <SelectOption key={w.id} value={w.id}>
                {walletLabel(w)}
              </SelectOption>
            ))}
          </SelectField>
        </DealField>
      ) : (
        <DealField
          label={company ? t("deal.companyAccount") : t("deal.destAccount")}
          path={p("destination.accountRef")}
          error={err.account}
          hint={company ? null : t("deal.destAccountHint")}
          className="col-span-2"
        >
          {company && companyAccounts.length > 0 ? (
            <SelectField
              {...fieldA11y(p("destination.accountRef"), err.account)}
              value={row.accountRef}
              onValueChange={(v) => put("accountRef", v)}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              <SelectOption value="">{t("deal.pickAccount")}</SelectOption>
              {companyAccounts.map((a) => (
                <SelectOption key={a.id} value={a.id}>
                  {a.label || a.bank} · {a.account} · {a.ccy}
                </SelectOption>
              ))}
            </SelectField>
          ) : (
            <Input
              {...fieldA11y(p("destination.accountRef"), err.account)}
              value={row.accountRef}
              onChange={(e) => put("accountRef", e.target.value)}
              className="mono h-8"
              spellCheck={false}
            />
          )}
        </DealField>
      )}
      {wallet && !row.walletId ? (
        <DealField
          label={t("deal.destAddress")}
          path={p("destination.address")}
          className="col-span-2"
        >
          <Input
            {...fieldA11y(p("destination.address"), null)}
            value={row.address}
            onChange={(e) => put("address", e.target.value)}
            className="mono h-8"
            spellCheck={false}
          />
        </DealField>
      ) : null}
      {side === "gives" ? (
        <DealField
          label={t("deal.sourceWallet")}
          path={p("sourceWalletId")}
          error={err.source}
          className="col-span-2"
        >
          <SelectField
            {...fieldA11y(p("sourceWalletId"), err.source)}
            value={row.sourceWalletId}
            onValueChange={(v) => put("sourceWalletId", v)}
            className="border-input bg-background mono h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="">{t("tx.form.none")}</SelectOption>
            {customerWallets.map((w) => (
              <SelectOption key={w.id} value={w.id}>
                {walletLabel(w)}
              </SelectOption>
            ))}
          </SelectField>
        </DealField>
      ) : null}
      <DealField
        label={t("deal.transferRef")}
        path={p("transferRef")}
        className="col-span-2"
      >
        <Input
          {...fieldA11y(p("transferRef"), null)}
          value={row.transferRef}
          onChange={(e) => put("transferRef", e.target.value)}
          className="mono h-8"
          spellCheck={false}
        />
      </DealField>
    </fieldset>
  );
}
