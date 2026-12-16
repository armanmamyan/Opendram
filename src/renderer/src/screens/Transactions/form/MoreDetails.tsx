import type { ReactNode } from "react";
import { useI18n } from "@apollo/kit";
import { VENUES } from "@apollo/engine/schema";
import { ChevronDown } from "lucide-react";
import { Input } from "../../../components/controls";
import { EnumSelect, Field } from "../../../components/bits";
import { EconomicsLegs } from "./EconomicsLegs";
import { FeeBlock } from "./FeeBlock";
import type { TxFormApi } from "./tx-form";

/** Step 4: everything most deals do not need, collapsed until used. */
export function MoreDetails({
  api,
  open,
  onToggle,
  customFields,
}: {
  api: TxFormApi;
  open: boolean;
  onToggle: (open: boolean) => void;
  customFields: ReactNode;
}) {
  const { t } = useI18n();
  const { f, set, errFor, visible, required, locale } = api;
  return (
    <details
      className="border-border bg-card group rounded-md border"
      open={open}
      onToggle={(e) => onToggle((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="flex cursor-pointer list-none items-baseline gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span
          className="bg-muted text-muted-foreground num flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
          aria-hidden
        >
          4
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {t("tx.form.section.more")}
          </span>
          <span className="text-muted-foreground block text-xs">
            {t("tx.form.section.moreHint")}
          </span>
        </span>
        <ChevronDown
          className="text-muted-foreground size-4 self-center transition-transform group-open:rotate-180"
          aria-hidden
        />
      </summary>
      <div className="border-border/60 space-y-4 border-t p-4">
        <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
          {visible("tx.venue") ? (
            <Field
              label={t("tx.form.venue")}
              htmlFor="tf-venue"
              error={errFor("venue")}
            >
              <EnumSelect
                id="tf-venue"
                value={f.venue}
                values={VENUES}
                onChange={(v) => v && set("venue", v)}
                locale={locale}
              />
            </Field>
          ) : null}
          {visible("tx.fee") ? (
            <>
              <Field
                label={t("tx.form.fee")}
                htmlFor="tf-fee"
                error={errFor("fee")}
              >
                <Input
                  id="tf-fee"
                  inputMode="decimal"
                  value={f.fee}
                  onChange={(e) => set("fee", e.target.value)}
                  className="num h-8"
                  required={required("tx.fee")}
                />
              </Field>
              <Field
                label={`${t("tx.form.fee")} ${t("tx.form.quoteCcy").toLowerCase()}`}
                htmlFor="tf-feeCcy"
              >
                <Input
                  id="tf-feeCcy"
                  value={f.feeCcy}
                  onChange={(e) => set("feeCcy", e.target.value)}
                  className="mono h-8"
                  maxLength={4}
                />
              </Field>
            </>
          ) : null}
        </div>
        {f.direction !== "fee" ? (
          <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
            <EconomicsLegs api={api} />
          </div>
        ) : null}
        <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
          <FeeBlock api={api} />
        </div>
        {customFields ? (
          <div className="grid grid-cols-2 gap-3">{customFields}</div>
        ) : null}
      </div>
    </details>
  );
}
