import type { ReactNode } from "react";
import { useI18n } from "@apollo/kit";
import { VENUES } from "@apollo/engine/schema";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "../../../components/controls";
import { DealEnumSelect } from "./DealEnumSelect";
import { TxSection } from "../form/TxSection";
import { DealField } from "./DealField";
import { fieldA11y, type DealFormApi } from "./deal-form";

/** Step 6: comments, pack-required ledger fields and custom pack fields. */
export function DealMore({
  api,
  visible,
  required,
  customFields,
  adjustReason,
}: {
  api: DealFormApi;
  visible: (key: string) => boolean;
  required: (key: string) => boolean;
  customFields: ReactNode;
  adjustReason: { value: string; onChange: (v: string) => void } | null;
}) {
  const { t } = useI18n();
  const { f, set, errFor, locale } = api;
  const commentErr = errFor("deal.customerComment");
  const noteErr = errFor("note");
  const refErr = errFor("txRef");
  const venueErr = errFor("venue");
  const feeErr = errFor("fee");
  return (
    <TxSection
      step={6}
      title={t("deal.section.more")}
      hint={t("deal.section.moreHint")}
    >
      {adjustReason ? (
        <DealField
          label={t("common.reason")}
          path="reason"
          hint={t("deal.adjustReasonHint")}
          className="col-span-full"
        >
          <Input
            {...fieldA11y("reason", null)}
            value={adjustReason.value}
            onChange={(e) => adjustReason.onChange(e.target.value)}
            className="h-8"
            required
          />
        </DealField>
      ) : null}
      <DealField
        label={t("deal.customerComment")}
        path="deal.customerComment"
        error={commentErr}
        hint={t("deal.customerCommentHint")}
        className="col-span-full"
      >
        <Textarea
          {...fieldA11y("deal.customerComment", commentErr)}
          value={f.customerComment}
          onChange={(e) => set("customerComment", e.target.value)}
          rows={2}
          maxLength={4000}
        />
      </DealField>
      {visible("tx.note") || required("tx.note") ? (
        <DealField
          label={t("deal.note")}
          path="note"
          error={noteErr}
          hint={t("deal.noteHint")}
          className="col-span-full"
        >
          <Textarea
            {...fieldA11y("note", noteErr)}
            value={f.note}
            onChange={(e) => set("note", e.target.value)}
            rows={2}
            required={required("tx.note")}
          />
        </DealField>
      ) : null}
      {visible("tx.txRef") || required("tx.txRef") ? (
        <DealField
          label={t("tx.form.txRef")}
          path="txRef"
          error={refErr}
          className="col-span-2"
        >
          <Input
            {...fieldA11y("txRef", refErr)}
            value={f.txRef}
            onChange={(e) => set("txRef", e.target.value)}
            className="mono h-8"
            spellCheck={false}
            required={required("tx.txRef")}
          />
        </DealField>
      ) : null}
      {required("tx.venue") ? (
        <DealField label={t("tx.form.venue")} path="venue" error={venueErr}>
          <DealEnumSelect
            a11y={fieldA11y("venue", venueErr)}
            value={(f.venue || "otc_desk") as (typeof VENUES)[number]}
            values={VENUES}
            onChange={(v) => v && set("venue", v)}
          />
        </DealField>
      ) : null}
      {required("tx.fee") ? (
        <DealField label={t("tx.form.fee")} path="fee" error={feeErr}>
          <Input
            {...fieldA11y("fee", feeErr)}
            inputMode="decimal"
            value={f.fee}
            onChange={(e) => set("fee", e.target.value)}
            className="num h-8"
            required
          />
        </DealField>
      ) : null}
      {customFields ? (
        <div className="col-span-full grid grid-cols-2 gap-3">
          {customFields}
        </div>
      ) : null}
    </TxSection>
  );
}
