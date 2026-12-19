import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import type { TxOperationalState } from "@apollo/engine";
import { Checkbox } from "../../../components/controls";
import { failureOf, useLocale } from "../../../components/bits";
import { call, failureMessage } from "../../../lib/casp";
import { fmtDateTime } from "../../../lib/format";

/**
 * "Customer signed" after posting: an operational event, never a change to
 * the posted row. It does not gate export or settlement.
 */
export function DealSignature({
  txId,
  signature,
  readOnly,
  onChanged,
}: {
  txId: string;
  signature: TxOperationalState["signature"];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  // Hold the operator's choice until the reloaded state arrives.
  useEffect(() => setOptimistic(null), [signature.signed, signature.at]);
  const checked = optimistic ?? signature.signed;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Checkbox
          id="deal-signature"
          aria-labelledby="deal-signature-label"
          checked={checked}
          disabled={readOnly || busy}
          aria-describedby="deal-signature-hint"
          onCheckedChange={async (v) => {
            const signed = v === true;
            setOptimistic(signed);
            setBusy(true);
            try {
              await call("tx.signature.set", { txId, signed });
              onChanged();
            } catch (err) {
              const f = failureOf(err);
              toast.error(f ? failureMessage(f, locale) : String(err));
              setOptimistic(null);
            } finally {
              setBusy(false);
            }
          }}
        />
        <label id="deal-signature-label" htmlFor="deal-signature">
          {t("deal.signed")}
        </label>
      </div>
      <span id="deal-signature-hint" className="text-muted-foreground text-xs">
        {signature.at
          ? t("deal.detail.signedAt", {
              when: fmtDateTime(signature.at, locale),
              by: signature.by ?? "—",
            })
          : t("deal.signedHint")}
      </span>
    </div>
  );
}
