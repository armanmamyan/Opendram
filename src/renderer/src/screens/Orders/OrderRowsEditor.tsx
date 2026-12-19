import { useI18n } from "@apollo/kit";
import { NETWORKS } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { Input, SuggestionInput } from "../../components/controls";
import { useLocale } from "../../components/bits";
import { enumLabel } from "../../i18n";
import { emptyRow, type RowDraft } from "./rows";

/** Repeatable crypto rows for one side of an order (same asset on two networks = two rows). */
export function OrderRowsEditor({
  id,
  title,
  rows,
  onChange,
  assets,
}: {
  id: string;
  title: string;
  rows: RowDraft[];
  onChange: (rows: RowDraft[]) => void;
  assets: { code: string; networks: string[] }[];
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const set = (i: number, patch: Partial<RowDraft>) =>
    onChange(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-medium">{title}</legend>
      <div className="text-muted-foreground grid grid-cols-[5.5rem_minmax(0,1fr)_6rem_6rem_2rem] gap-2 text-xs">
        <span>{t("orders.form.asset")}</span>
        <span>{t("orders.form.network")}</span>
        <span>{t("orders.form.qty")}</span>
        <span>{t("orders.form.quotedRate")}</span>
        <span />
      </div>
      {rows.map((r, i) => {
        const networks = assets.find(
          (a) => a.code === r.asset.trim().toUpperCase(),
        )?.networks ?? [...NETWORKS];
        const n = i + 1;
        return (
          <div
            key={i}
            className="grid grid-cols-[5.5rem_minmax(0,1fr)_6rem_6rem_2rem] items-center gap-2"
          >
            <SuggestionInput
              id={`${id}-asset-${i}`}
              value={r.asset}
              onValueChange={(v) => set(i, { asset: v })}
              suggestions={assets.map((a) => a.code)}
              aria-label={`${title} · ${t("orders.form.asset")} ${n}`}
              className="mono h-8"
              required
            />
            <SuggestionInput
              id={`${id}-network-${i}`}
              value={r.network}
              onValueChange={(v) => set(i, { network: v })}
              suggestions={networks}
              formatOption={(v) => enumLabel(v, locale)}
              placeholder={t("orders.rows.anyNetwork")}
              aria-label={`${title} · ${t("orders.form.network")} ${n}`}
              className="mono h-8"
            />
            <Input
              id={`${id}-qty-${i}`}
              inputMode="decimal"
              value={r.qty}
              onChange={(e) => set(i, { qty: e.target.value })}
              aria-label={`${title} · ${t("orders.form.qty")} ${n}`}
              className="num h-8"
              placeholder="10000"
              required
            />
            <Input
              id={`${id}-rate-${i}`}
              inputMode="decimal"
              value={r.quotedRate}
              onChange={(e) => set(i, { quotedRate: e.target.value })}
              aria-label={`${title} · ${t("orders.form.quotedRate")} ${n}`}
              className="num h-8"
              placeholder="390.00"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              disabled={rows.length <= 1}
              aria-label={`${t("orders.rows.remove")} ${n}`}
              title={t("orders.rows.remove")}
              onClick={() => onChange(rows.filter((_, k) => k !== i))}
            >
              <X aria-hidden />
            </Button>
          </div>
        );
      })}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          const last = rows.at(-1);
          onChange([...rows, emptyRow(last?.asset, last?.network)]);
        }}
      >
        <Plus aria-hidden />
        {t("orders.rows.add")}
      </Button>
    </fieldset>
  );
}
