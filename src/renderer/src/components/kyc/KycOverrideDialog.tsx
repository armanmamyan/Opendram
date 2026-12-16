import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import {
  OVERRIDE_REASON_CODES,
  type OverrideReasonCode,
} from "@apollo/engine/schema";
import { Textarea } from "@/components/ui/textarea";
import { call } from "../../lib/casp";
import { ConfirmDialog, EnumSelect, Field, useLocale } from "../bits";

/**
 * Compliance/owner override (spec §5, §7.8). Writes applicant.manual_override
 * to approved; the person stays approved for every later booking.
 */
export function KycOverrideDialog({
  open,
  onOpenChange,
  subjectId,
  subjectName,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  subjectId: string;
  subjectName: string;
  onDone?: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [reason, setReason] = useState("");
  const [code, setCode] = useState<OverrideReasonCode>("staff_review");
  useEffect(() => {
    if (open) {
      setReason("");
      setCode("staff_review");
    }
  }, [open]);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("kyc.override.title")}
      body={t("kyc.override.body", { name: subjectName })}
      confirmLabel={t("kyc.override.confirm")}
      onConfirm={async () => {
        await call("applicant.override", {
          subjectId,
          reasonText: reason,
          reasonCode: code,
        });
        onDone?.();
      }}
    >
      <div className="space-y-3">
        <Field label={t("kyc.override.reasonCode")} htmlFor="ko-code">
          <EnumSelect
            id="ko-code"
            value={code}
            values={OVERRIDE_REASON_CODES}
            onChange={(v) => v && setCode(v)}
            locale={locale}
          />
        </Field>
        <Field label={t("kyc.override.reason")} htmlFor="ko-reason">
          <Textarea
            id="ko-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
