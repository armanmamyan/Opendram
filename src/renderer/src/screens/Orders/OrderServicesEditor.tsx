import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { Plus, X } from "lucide-react";
import { Input } from "../../components/controls";
import { emptyService, type ServiceDraft } from "./rows";

/** Named services of a consultancy order, each with an optional agreed price. */
export function OrderServicesEditor({
  id,
  services,
  onChange,
  ccy,
}: {
  id: string;
  services: ServiceDraft[];
  onChange: (services: ServiceDraft[]) => void;
  ccy: string;
}) {
  const { t } = useI18n();
  const set = (i: number, patch: Partial<ServiceDraft>) =>
    onChange(services.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const title = t("orders.rows.services");
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-xs font-medium">{title}</legend>
      <div className="text-muted-foreground grid grid-cols-[minmax(0,1fr)_8rem_2rem] gap-2 text-xs">
        <span>{t("orders.rows.service")}</span>
        <span>
          {t("orders.rows.price")} · {ccy}
        </span>
        <span />
      </div>
      {services.map((s, i) => {
        const n = i + 1;
        return (
          <div
            key={i}
            className="grid grid-cols-[minmax(0,1fr)_8rem_2rem] items-center gap-2"
          >
            <Input
              id={`${id}-name-${i}`}
              value={s.name}
              onChange={(e) => set(i, { name: e.target.value })}
              aria-label={`${t("orders.rows.service")} ${n}`}
              className="h-8"
              required
            />
            <Input
              id={`${id}-price-${i}`}
              inputMode="decimal"
              value={s.price}
              onChange={(e) => set(i, { price: e.target.value })}
              aria-label={`${t("orders.rows.price")} ${n}`}
              className="num h-8"
              placeholder="25000"
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              disabled={services.length <= 1}
              aria-label={`${t("orders.rows.remove")} ${n}`}
              title={t("orders.rows.remove")}
              onClick={() => onChange(services.filter((_, k) => k !== i))}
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
        onClick={() => onChange([...services, emptyService()])}
      >
        <Plus aria-hidden />
        {t("orders.rows.addService")}
      </Button>
    </fieldset>
  );
}
