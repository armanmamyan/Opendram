import { useI18n } from "@apollo/kit";
import type { TxListItem } from "@apollo/engine";
import { DealSettlementPanel } from "./DealSettlementPanel";
import { DealSignature } from "./DealSignature";
import { InstructionExport } from "./InstructionExport";

/**
 * What happens to a posted deal after posting: the printed instruction, the
 * customer's signature mark and settlement. None of these blocks another.
 */
export function DealOperational({
  tx,
  readOnly,
  exportFailed,
  onChanged,
}: {
  tx: TxListItem;
  /** Void or replaced rows, and seed rows. */
  readOnly: boolean;
  exportFailed: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const op = tx.operational;
  return (
    <div className="mb-4 space-y-4">
      <section
        aria-labelledby="deal-document-title"
        className="border-border bg-card space-y-3 rounded-md border p-4"
      >
        <h2 id="deal-document-title" className="text-sm font-semibold">
          {t("deal.detail.document")}
        </h2>
        {tx.status !== "void" ? (
          <InstructionExport txId={tx.id} failedOnArrival={exportFailed} />
        ) : null}
        <DealSignature
          txId={tx.id}
          signature={op.signature}
          readOnly={readOnly}
          onChanged={onChanged}
        />
        {op.documents.length > 0 ? (
          <p className="text-muted-foreground text-xs">
            {t("deal.detail.exported", { count: op.documents.length })}
          </p>
        ) : null}
      </section>
      <DealSettlementPanel
        txId={tx.id}
        settlement={op.settlement}
        readOnly={readOnly}
        onChanged={onChanged}
      />
    </div>
  );
}
