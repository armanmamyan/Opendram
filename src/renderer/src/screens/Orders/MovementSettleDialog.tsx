import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { OrderListItem } from "@apollo/engine";
import {
  MOVEMENT_SETTLEMENT_STATUSES,
  type MovementSettlementStatus,
} from "@apollo/engine/schema";
import { Input } from "../../components/controls";
import {
  ConfirmDialog,
  EnumSelect,
  Field,
  useLocale,
} from "../../components/bits";
import { enumLabel } from "../../i18n";
import { call } from "../../lib/casp";

type Movement = OrderListItem["movements"][number];

/** Mark one movement settled, failed or back to pending, with its transfer reference. */
export function MovementSettleDialog({
  txId,
  movement,
  onOpenChange,
  onSaved,
}: {
  txId: string;
  movement: Movement | null;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [status, setStatus] = useState<MovementSettlementStatus>("settled");
  const [transferRef, setTransferRef] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!movement) return;
    setStatus("settled");
    setTransferRef(movement.transferRef);
    setNote("");
  }, [movement]);
  const title = movement
    ? `${t("orders.settlement.mark")} · ${movement.qty ?? ""} ${movement.asset}${
        movement.network ? ` · ${enumLabel(movement.network, locale)}` : ""
      }`
    : t("orders.settlement.mark");
  return (
    <ConfirmDialog
      open={!!movement}
      onOpenChange={onOpenChange}
      title={title}
      onConfirm={async () => {
        if (!movement) return;
        await call("tx.settlement.update", {
          txId,
          movementId: movement.movementId,
          status,
          transferRef: transferRef.trim(),
          note: note.trim(),
        });
        onSaved();
      }}
    >
      <div className="space-y-3">
        <Field label={t("orders.settlement.status")} htmlFor="mv-status">
          <EnumSelect
            id="mv-status"
            value={status}
            values={MOVEMENT_SETTLEMENT_STATUSES}
            onChange={(v) => v && setStatus(v)}
            locale={locale}
          />
        </Field>
        <Field label={t("orders.detail.transferRef")} htmlFor="mv-ref">
          <Input
            id="mv-ref"
            value={transferRef}
            onChange={(e) => setTransferRef(e.target.value)}
            className="mono h-8"
            autoFocus
          />
        </Field>
        <Field label={t("orders.settlement.note")} htmlFor="mv-note">
          <Input
            id="mv-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-8"
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}
