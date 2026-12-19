import { useI18n } from "@apollo/kit";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "../../../components/controls";
import { DealField } from "./DealField";
import { fieldA11y, type DealFormApi, type ServiceForm } from "./deal-form";

/** One named consultancy service and its price. */
export function ServiceRow({
  api,
  index,
  row,
  canRemove,
  onChange,
  onRemove,
}: {
  api: DealFormApi;
  index: number;
  row: ServiceForm;
  canRemove: boolean;
  onChange: (row: ServiceForm) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const { f, errFor } = api;
  const at = `deal.services.${index}`;
  const n = index + 1;
  const nameErr = errFor(`${at}.name`);
  const priceErr = errFor(`${at}.priceMinor`);
  return (
    <fieldset
      className="col-span-full grid min-w-0 grid-cols-[minmax(0,1fr)_10rem_auto] items-start gap-3"
      aria-label={t("deal.row", { n })}
    >
      <DealField
        label={t("deal.serviceName")}
        path={`${at}.name`}
        error={nameErr}
      >
        <Input
          {...fieldA11y(`${at}.name`, nameErr)}
          value={row.name}
          onChange={(e) => onChange({ ...row, name: e.target.value })}
          className="h-8"
        />
      </DealField>
      <DealField
        label={t("deal.servicePrice", { ccy: f.valuationCcy })}
        path={`${at}.priceMinor`}
        error={priceErr}
      >
        <Input
          {...fieldA11y(`${at}.priceMinor`, priceErr)}
          inputMode="decimal"
          value={row.price}
          onChange={(e) => onChange({ ...row, price: e.target.value })}
          className="num h-8"
          placeholder="0.00"
        />
      </DealField>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mt-6 h-8 px-2"
        disabled={!canRemove}
        aria-label={t("deal.removeRow", { n })}
        title={t("deal.removeRow", { n })}
        onClick={onRemove}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </Button>
    </fieldset>
  );
}
