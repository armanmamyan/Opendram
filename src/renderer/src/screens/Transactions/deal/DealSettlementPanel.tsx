import { useI18n } from "@apollo/kit";
import type { TxOperationalState } from "@apollo/engine";
import { MovementSettlementRow } from "./MovementSettlementRow";
import { SettlementStatus } from "./SettlementStatus";

/** Per-movement settlement after posting; independent of the posted amounts. */
export function DealSettlementPanel({
  txId,
  settlement,
  readOnly,
  onChanged,
}: {
  txId: string;
  settlement: TxOperationalState["settlement"];
  readOnly: boolean;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  if (settlement.movements.length === 0) return null;
  return (
    <section
      aria-labelledby="deal-settlement-title"
      className="border-border bg-card rounded-md border p-4"
    >
      <header className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="deal-settlement-title" className="text-sm font-semibold">
            {t("deal.detail.settlement")}
          </h2>
          <p className="text-muted-foreground text-xs">
            {t("deal.detail.settlementHint")}
          </p>
        </div>
        <SettlementStatus status={settlement.overall} />
      </header>
      <ul>
        {settlement.movements.map((m) => (
          <MovementSettlementRow
            key={`${m.movementId}-${m.at ?? ""}`}
            txId={txId}
            movement={m}
            readOnly={readOnly}
            onSaved={onChanged}
          />
        ))}
      </ul>
    </section>
  );
}
