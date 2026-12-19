import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { Subject } from "@apollo/engine/schema";
import { call } from "../../lib/casp";
import { ConfirmDialog } from "../bits";
import { ManualKycFields } from "./ManualKycFields";
import {
  manualDefaults,
  manualNeedsReason,
  manualPayload,
  type ManualKycValue,
} from "./manual-kyc";

/** "Use manual instead" on the user page: a new manual applicant becomes current. */
export function ManualKycDialog({
  open,
  onOpenChange,
  subject,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  subject: Subject;
  onDone?: (status: string) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState<ManualKycValue>(() =>
    manualDefaults(subject),
  );
  const [showErrors, setShowErrors] = useState(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!open) setDirty(false);
    if (open && !dirty) {
      setValue(manualDefaults(subject));
      setShowErrors(false);
    }
  }, [open, subject, dirty]);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("kyc.manual.title")}
      body={t("kyc.method.manual.hint")}
      confirmLabel={t("kyc.manual.save")}
      onConfirm={async () => {
        if (manualNeedsReason(value)) {
          setShowErrors(true);
          throw new Error(t("kyc.manual.reasonHint"));
        }
        const a = await call(
          "applicant.manual",
          manualPayload(subject.id, value, subject),
        );
        onDone?.(a.kycStatus);
      }}
    >
      <ManualKycFields
        value={value}
        onChange={(next) => {
          setDirty(true);
          setValue(next);
        }}
        idPrefix="md-kyc"
        showErrors={showErrors}
      />
    </ConfirmDialog>
  );
}
