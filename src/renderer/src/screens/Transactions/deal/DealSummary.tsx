import type { ReactNode } from "react";
import { useI18n } from "@apollo/kit";
import type { Deal, DealTotals } from "@apollo/engine/deal";
import { cn } from "@apollo/ui";
import { CircleCheck, CircleAlert } from "lucide-react";
import { enumLabel } from "../../../i18n";
import { useLocale } from "../../../components/bits";
import { fmtMoney } from "../../../lib/format";
import { fmtBps, fmtDealMoney } from "./deal-format";

export interface SummaryBlocker {
  path: string;
  message: string;
}

/**
 * Live review of a deal. Everything shown comes from calculateDeal (before
 * posting) or the stored totals (after), so the two always agree.
 */
export function DealSummary({
  deal,
  totals,
  blockers,
  onJump,
  className,
}: {
  deal: Deal;
  totals: DealTotals;
  /** Omitted on a posted row. */
  blockers?: SummaryBlocker[];
  onJump?: (path: string) => void;
  className?: string;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const ccy = deal.valuationCcy;
  const m = (v: number | null | undefined) => fmtDealMoney(v, ccy);
  const cc = deal.charges.companyCommission;
  const line = (
    label: ReactNode,
    value: ReactNode,
    opts: { strong?: boolean; sub?: boolean; key?: string } = {},
  ) => (
    <div
      key={opts.key}
      className={cn(
        "flex items-baseline justify-between gap-3",
        opts.sub && "text-muted-foreground pl-3 text-xs",
        opts.strong &&
          "border-border mt-1 border-t pt-2 text-base font-semibold",
      )}
    >
      <dt className="min-w-0">{label}</dt>
      <dd className="num shrink-0 text-right">{value}</dd>
    </div>
  );
  const rows = (side: "gives" | "receives") =>
    deal[side].map((r, i) =>
      line(
        <span className="mono">
          {r.asset || "—"}
          {r.network ? ` · ${enumLabel(r.network, locale)}` : ""}
          <span className="text-muted-foreground">
            {" "}
            {fmtMoney(r.qty ?? "0")} × {fmtMoney(r.rate ?? "0")}
          </span>
        </span>,
        m(r.valueMinor ?? 0),
        { sub: true, key: `${side}-${r.id}-${i}` },
      ),
    );
  const charges = [
    line(t("deal.sum.reimbursement"), m(totals.reimbursementMinor), {
      key: "reimb",
    }),
    line(
      cc?.mode === "percent" && cc.input
        ? t("deal.sum.commissionPercent", {
            percent: cc.input,
            base: m(totals.commissionBaseMinor),
          })
        : t("deal.sum.commission"),
      m(totals.commissionMinor),
      { key: "comm" },
    ),
    line(t("deal.sum.compensation"), m(totals.compensationMinor), {
      key: "comp",
    }),
    line(
      t("deal.sum.vat", { rate: fmtBps(totals.vatRateBps) }),
      m(totals.vatMinor),
      { key: "vat" },
    ),
  ];

  let body: ReactNode;
  switch (deal.type) {
    case "buy":
      body = (
        <>
          {line(t("deal.sum.receivesValue"), m(totals.receivesMinor))}
          {rows("receives")}
          {charges}
          {line(t("deal.sum.charges"), m(totals.chargesMinor))}
          {line(t("deal.sum.payable"), m(totals.payableMinor), {
            strong: true,
          })}
        </>
      );
      break;
    case "consultancy":
      body = (
        <>
          {deal.services.map((s, i) =>
            line(s.name || "—", m(s.priceMinor ?? 0), {
              sub: true,
              key: `${s.id}-${i}`,
            }),
          )}
          {line(t("deal.sum.services"), m(totals.servicesMinor))}
          {charges}
          {line(t("deal.sum.charges"), m(totals.chargesMinor))}
          {line(t("deal.sum.payable"), m(totals.payableMinor), {
            strong: true,
          })}
        </>
      );
      break;
    case "sell":
      body = (
        <>
          {line(t("deal.sum.grossProceeds"), m(totals.givesMinor))}
          {rows("gives")}
          {charges}
          {line(t("deal.sum.deductions"), `− ${m(totals.chargesMinor)}`)}
          {line(t("deal.sum.payout"), m(totals.payoutMinor), {
            strong: true,
          })}
        </>
      );
      break;
    case "exchange": {
      const diff = totals.differenceMinor ?? 0;
      const higher = totals.higherSide ?? "equal";
      body = (
        <>
          {line(t("deal.sum.givesValue"), m(totals.givesMinor))}
          {rows("gives")}
          {line(t("deal.sum.receivesValue"), m(totals.receivesMinor))}
          {rows("receives")}
          {line(t("deal.sum.difference"), `${diff > 0 ? "+" : ""}${m(diff)}`, {
            strong: true,
          })}
          <p
            className={cn(
              "text-xs",
              higher === "equal"
                ? "text-muted-foreground"
                : "text-warning-text",
            )}
          >
            {t(`deal.sum.higher.${higher}`)}
          </p>
          {charges}
          {line(t("deal.sum.chargesPayable"), m(totals.chargesMinor), {
            strong: true,
          })}
        </>
      );
      break;
    }
  }

  return (
    <section
      aria-label={t("deal.summary")}
      className={cn(
        "border-border bg-card space-y-3 rounded-md border p-4 text-sm",
        className,
      )}
    >
      <header className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("deal.summary")}</h2>
        <span className="text-muted-foreground text-xs">
          {enumLabel(deal.type, locale)} · {ccy}
        </span>
      </header>
      <dl className="space-y-1.5" aria-live="polite">
        {body}
      </dl>
      {totals.payoutMinor !== null && totals.payoutMinor < 0 ? (
        <p className="text-destructive text-xs" role="alert">
          {t("deal.issue.negativePayout")}
        </p>
      ) : null}
      {blockers ? (
        blockers.length === 0 ? (
          <p className="text-success flex items-center gap-1.5 text-xs">
            <CircleCheck className="size-3.5" aria-hidden />
            {t("deal.sum.ready")}
          </p>
        ) : (
          <div className="space-y-1">
            <p className="text-warning-text flex items-center gap-1.5 text-xs font-medium">
              <CircleAlert className="size-3.5" aria-hidden />
              {t("deal.sum.toComplete", { count: blockers.length })}
            </p>
            <ul className="space-y-0.5 pl-5 text-xs">
              {blockers.slice(0, 6).map((b, i) => (
                <li key={`${b.path}-${i}`}>
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground text-left underline-offset-2 hover:underline"
                    onClick={() => onJump?.(b.path)}
                  >
                    {b.message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : null}
    </section>
  );
}
