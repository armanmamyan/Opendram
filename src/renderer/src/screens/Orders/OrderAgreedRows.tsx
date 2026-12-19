import { useI18n } from "@apollo/kit";
import type { OrderListItem } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import { useLocale } from "../../components/bits";
import { enumLabel } from "../../i18n";
import { fmtMoney } from "../../lib/format";

type Movement = OrderListItem["movements"][number];

const TONE: Record<string, string> = {
  settled: "positive",
  failed: "critical",
  pending: "caution",
};

/**
 * Every agreed row with the movement it matched on the customer transaction
 * and that movement's settlement, plus movements the order did not agree to.
 */
export function OrderAgreedRows({
  order: s,
  onSettle,
}: {
  order: OrderListItem;
  /** Omit to show settlement without controls. */
  onSettle?: (m: Movement) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const deal = s.movements.length > 0;
  const byId = new Map(s.movements.map((m) => [m.movementId, m]));
  const status = (m: Movement | undefined) =>
    m ? (
      <span className="desktop-status" data-tone={TONE[m.status] ?? "neutral"}>
        {enumLabel(m.status, locale)}
      </span>
    ) : s.txId && deal ? (
      <span className="text-destructive text-xs">
        {t("orders.detail.notMatched")}
      </span>
    ) : (
      "—"
    );
  const action = (m: Movement | undefined) =>
    m && onSettle ? (
      <Button size="sm" variant="ghost" onClick={() => onSettle(m)}>
        {t("orders.settlement.mark")}
      </Button>
    ) : null;
  const sides = (["gives", "receives"] as const).filter(
    (side) => s.terms[side].length > 0,
  );
  const extra = s.movements.filter((m) => m.orderRow === null);
  const head = (
    <tr className="text-muted-foreground text-left text-xs">
      <th className="py-1 pr-3 font-normal">{t("orders.form.asset")}</th>
      <th className="py-1 pr-3 font-normal">{t("orders.form.network")}</th>
      <th className="py-1 pr-3 text-right font-normal">
        {t("orders.form.qty")}
      </th>
      <th className="py-1 pr-3 text-right font-normal">
        {t("orders.form.quotedRate")}
      </th>
      <th className="py-1 pr-3 font-normal">{t("tx.col.settlement")}</th>
      <th className="py-1 pr-3 font-normal">
        {t("orders.detail.transferRef")}
      </th>
      <th className="py-1 font-normal" />
    </tr>
  );
  return (
    <div className="border-border bg-card space-y-4 overflow-x-auto rounded-md border p-4 text-sm">
      {sides.map((side) => (
        <table key={side} className="w-full">
          <caption className="mb-1 text-left text-xs font-medium">
            {t(`orders.rows.${side}`)}
          </caption>
          <thead>{head}</thead>
          <tbody>
            {s.terms[side].map((row) => {
              const m = row.movementId ? byId.get(row.movementId) : undefined;
              return (
                <tr key={row.index} className="border-border border-t">
                  <td className="mono py-1.5 pr-3">{row.asset}</td>
                  <td className="py-1.5 pr-3">
                    {row.network
                      ? enumLabel(row.network, locale)
                      : m?.network
                        ? `${t("orders.rows.anyNetwork")} · ${enumLabel(m.network, locale)}`
                        : t("orders.rows.anyNetwork")}
                  </td>
                  <td className="num py-1.5 pr-3 text-right">
                    {fmtMoney(row.qty)}
                  </td>
                  <td className="num py-1.5 pr-3 text-right">
                    {fmtMoney(row.quotedRate, s.quoteCcy)}
                  </td>
                  <td className="py-1.5 pr-3">{status(m)}</td>
                  <td
                    className="mono max-w-40 truncate py-1.5 pr-3 text-xs"
                    title={m?.transferRef || undefined}
                  >
                    {m?.transferRef || "—"}
                  </td>
                  <td className="py-1.5 text-right">{action(m)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ))}
      {extra.length > 0 && (
        <table className="w-full">
          <caption className="text-destructive mb-1 text-left text-xs font-medium">
            {t("orders.detail.unagreed")}
          </caption>
          <thead>{head}</thead>
          <tbody>
            {extra.map((m) => (
              <tr key={m.movementId} className="border-border border-t">
                <td className="mono py-1.5 pr-3">
                  {m.asset}
                  <span className="text-muted-foreground text-xs">
                    {" "}
                    · {t(`orders.rows.${m.side}`)}
                  </span>
                </td>
                <td className="py-1.5 pr-3">
                  {m.network ? enumLabel(m.network, locale) : "—"}
                </td>
                <td className="num py-1.5 pr-3 text-right">
                  {fmtMoney(m.qty)}
                </td>
                <td className="py-1.5 pr-3 text-right">—</td>
                <td className="py-1.5 pr-3">{status(m)}</td>
                <td className="mono max-w-40 truncate py-1.5 pr-3 text-xs">
                  {m.transferRef || "—"}
                </td>
                <td className="py-1.5 text-right">{action(m)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {s.terms.services.length > 0 && (
        <table className="w-full">
          <caption className="mb-1 text-left text-xs font-medium">
            {t("orders.rows.services")}
          </caption>
          <thead>
            <tr className="text-muted-foreground text-left text-xs">
              <th className="py-1 pr-3 font-normal">
                {t("orders.rows.service")}
              </th>
              <th className="py-1 pr-3 text-right font-normal">
                {t("orders.rows.price")}
              </th>
              <th className="py-1 font-normal" />
            </tr>
          </thead>
          <tbody>
            {s.terms.services.map((svc) => (
              <tr key={svc.index} className="border-border border-t">
                <td className="py-1.5 pr-3">{svc.name}</td>
                <td className="num py-1.5 pr-3 text-right">
                  {fmtMoney(svc.price, s.quoteCcy)}
                </td>
                <td className="py-1.5 text-right text-xs">
                  {s.txId && !svc.serviceId ? (
                    <span className="text-destructive">
                      {t("orders.detail.notMatched")}
                    </span>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
