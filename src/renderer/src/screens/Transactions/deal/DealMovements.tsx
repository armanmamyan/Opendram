import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { WalletListItem } from "@apollo/engine";
import type { CompanyAccount } from "@apollo/engine/schema";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TxSection } from "../form/TxSection";
import { MovementRow, type RefRateInfo } from "./MovementRow";
import { ServiceRow } from "./ServiceRow";
import {
  emptyMovement,
  emptyService,
  fieldDomId,
  sidesOf,
  type DealFormApi,
  type DealSide,
  type MovementForm,
} from "./deal-form";

/** Step 3: both sides from the customer's perspective, or the services. */
export function DealMovements({
  api,
  assetCodes,
  networksFor,
  customerWallets,
  orgWallets,
  companyAccounts,
  refRateFor,
}: {
  api: DealFormApi;
  assetCodes: string[];
  networksFor: (asset: string) => string[];
  customerWallets: WalletListItem[];
  orgWallets: WalletListItem[];
  companyAccounts: CompanyAccount[];
  refRateFor: (row: MovementForm) => RefRateInfo;
}) {
  const { t } = useI18n();
  const { f, update, errFor, calc } = api;
  const need = sidesOf(f.type);
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const addRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  useEffect(() => {
    if (!focusPath) return;
    document.getElementById(fieldDomId(focusPath))?.focus();
    setFocusPath(null);
  }, [focusPath]);

  const fiatLine = (text: string) => (
    <p className="bg-muted/50 text-muted-foreground col-span-full rounded-md px-3 py-2 text-sm">
      {text}
    </p>
  );

  const sideBlock = (side: DealSide) => {
    const rows = f[side];
    const values = calc.deal[side];
    const sideErr = errFor(`deal.${side}`);
    return (
      <div className="col-span-full space-y-2" key={side}>
        <h3 className="text-sm font-semibold">
          {side === "gives" ? t("deal.gives") : t("deal.receives")}
        </h3>
        {sideErr ? (
          <p className="text-destructive text-xs" role="alert">
            {sideErr}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-3 @xl:grid-cols-4">
          {rows.map((row, i) => (
            <MovementRow
              key={row.id}
              api={api}
              side={side}
              index={i}
              row={row}
              valueMinor={values[i]?.valueMinor}
              refRate={refRateFor(row)}
              assetCodes={assetCodes}
              networksFor={networksFor}
              customerWallets={customerWallets}
              orgWallets={orgWallets}
              companyAccounts={companyAccounts}
              canRemove={rows.length > 1}
              onChange={(next) =>
                update((s) => ({
                  ...s,
                  [side]: s[side].map((m) => (m.id === row.id ? next : m)),
                }))
              }
              onRemove={() => {
                update((s) => ({
                  ...s,
                  [side]: s[side].filter((m) => m.id !== row.id),
                }));
                addRefs.current[side]?.focus();
              }}
            />
          ))}
        </div>
        <Button
          ref={(el) => {
            addRefs.current[side] = el;
          }}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            // A second row usually repeats the asset on another network.
            const last = rows[rows.length - 1];
            const next = {
              ...emptyMovement(side),
              asset: last?.asset ?? "",
              rate: last?.rate ?? "",
            };
            update((s) => ({ ...s, [side]: [...s[side], next] }));
            setFocusPath(
              `deal.${side}.${rows.length}.${last?.asset ? "network" : "asset"}`,
            );
          }}
        >
          <Plus aria-hidden /> {t("deal.addRow")}
        </Button>
      </div>
    );
  };

  const servicesErr = errFor("deal.services");
  return (
    <TxSection
      step={3}
      title={t("deal.section.movements")}
      hint={t("deal.section.movementsHint")}
    >
      {f.type === "buy" || f.type === "consultancy"
        ? fiatLine(t("deal.givesFiat", { ccy: f.valuationCcy }))
        : null}
      {need.gives ? sideBlock("gives") : null}
      {need.receives ? sideBlock("receives") : null}
      {f.type === "sell"
        ? fiatLine(t("deal.receivesFiat", { ccy: f.valuationCcy }))
        : null}
      {need.services ? (
        <div className="col-span-full space-y-2">
          <h3 className="text-sm font-semibold">{t("deal.services")}</h3>
          {servicesErr ? (
            <p className="text-destructive text-xs" role="alert">
              {servicesErr}
            </p>
          ) : null}
          <div className="grid gap-3">
            {f.services.map((row, i) => (
              <ServiceRow
                key={row.id}
                api={api}
                index={i}
                row={row}
                canRemove={f.services.length > 1}
                onChange={(next) =>
                  update((s) => ({
                    ...s,
                    services: s.services.map((x) =>
                      x.id === row.id ? next : x,
                    ),
                  }))
                }
                onRemove={() => {
                  update((s) => ({
                    ...s,
                    services: s.services.filter((x) => x.id !== row.id),
                  }));
                  addRefs.current.services?.focus();
                }}
              />
            ))}
          </div>
          <Button
            ref={(el) => {
              addRefs.current.services = el;
            }}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              update((s) => ({
                ...s,
                services: [...s.services, emptyService()],
              }));
              setFocusPath(`deal.services.${f.services.length}.name`);
            }}
          >
            <Plus aria-hidden /> {t("deal.addService")}
          </Button>
        </div>
      ) : null}
    </TxSection>
  );
}
