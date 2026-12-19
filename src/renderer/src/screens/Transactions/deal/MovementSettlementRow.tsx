import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { MovementSettlementState } from "@apollo/engine";
import {
  MOVEMENT_SETTLEMENT_STATUSES,
  type MovementSettlementStatus,
} from "@apollo/engine/deal";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Input } from "../../../components/controls";
import { failureOf, useLocale } from "../../../components/bits";
import { DealEnumSelect } from "./DealEnumSelect";
import { DealField } from "./DealField";
import { fieldA11y } from "./deal-form";
import { enumLabel } from "../../../i18n";
import { call, failureMessage } from "../../../lib/casp";
import { fmtDateTime } from "../../../lib/format";
import { SettlementStatus } from "./SettlementStatus";

/** One movement's delivery: status, transfer reference and a note. */
export function MovementSettlementRow({
  txId,
  movement,
  readOnly,
  onSaved,
}: {
  txId: string;
  movement: MovementSettlementState;
  readOnly: boolean;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [status, setStatus] = useState<MovementSettlementStatus>(
    movement.status,
  );
  const [transferRef, setTransferRef] = useState(movement.transferRef);
  const [note, setNote] = useState(movement.note);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const changed =
    status !== movement.status ||
    transferRef !== movement.transferRef ||
    note !== movement.note;
  const id = `settle-${movement.movementId}`;
  async function save() {
    setBusy(true);
    setFailure(null);
    try {
      await call("tx.settlement.update", {
        txId,
        movementId: movement.movementId,
        status,
        transferRef: transferRef.trim(),
        note: note.trim(),
      });
      onSaved();
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <li className="border-border space-y-2 border-b py-3 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm">
          <span className="text-muted-foreground text-xs">
            {movement.side === "gives" ? t("deal.gives") : t("deal.receives")}{" "}
            ·{" "}
          </span>
          <span className="mono">
            {movement.asset}
            {movement.network
              ? ` · ${enumLabel(movement.network, locale)}`
              : ""}
          </span>
        </span>
        <SettlementStatus status={movement.status} />
      </div>
      {readOnly ? (
        <p className="text-muted-foreground text-xs">
          {[movement.transferRef, movement.note].filter(Boolean).join(" · ") ||
            "—"}
        </p>
      ) : (
        <form
          className="grid grid-cols-[9rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (changed && !busy) void save();
          }}
        >
          <DealField label={t("common.status")} path={`${id}.status`}>
            <DealEnumSelect
              a11y={fieldA11y(`${id}.status`, null)}
              value={status}
              values={MOVEMENT_SETTLEMENT_STATUSES}
              onChange={(v) => v && setStatus(v)}
            />
          </DealField>
          <DealField label={t("deal.transferRef")} path={`${id}.ref`}>
            <Input
              {...fieldA11y(`${id}.ref`, null)}
              value={transferRef}
              onChange={(e) => setTransferRef(e.target.value)}
              className="mono h-8"
              spellCheck={false}
            />
          </DealField>
          <DealField label={t("deal.detail.settleNote")} path={`${id}.note`}>
            <Input
              {...fieldA11y(`${id}.note`, null)}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-8"
            />
          </DealField>
          <Button type="submit" size="sm" disabled={!changed || busy}>
            {t("common.save")}
          </Button>
        </form>
      )}
      {failure ? (
        <p className="text-destructive text-xs" role="alert">
          {failureMessage(failure, locale)}
        </p>
      ) : null}
      {movement.history.length > 0 ? (
        <details className="text-xs">
          <summary className="text-muted-foreground cursor-pointer">
            {t("deal.detail.history", { count: movement.history.length })}
          </summary>
          <ul className="mt-1 space-y-0.5">
            {movement.history.map((h, i) => (
              <li key={`${h.at}-${i}`} className="text-muted-foreground">
                <span className="num">{fmtDateTime(h.at, locale)}</span> ·{" "}
                {enumLabel(h.status, locale)} · {h.by}
                {h.transferRef ? ` · ${h.transferRef}` : ""}
                {h.note ? ` · ${h.note}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  );
}
