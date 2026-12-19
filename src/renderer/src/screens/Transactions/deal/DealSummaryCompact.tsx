import { useI18n } from "@apollo/kit";
import type { DealTotals, DealType } from "@apollo/engine/deal";
import { ChevronUp } from "lucide-react";
import { cn } from "@apollo/ui";
import { fmtDealMoney } from "./deal-format";

/** One-line summary for narrow windows; toggles the full summary. */
export function DealSummaryCompact({
  type,
  ccy,
  totals,
  blockerCount,
  open,
  onToggle,
  controls,
}: {
  type: DealType;
  ccy: string;
  totals: DealTotals;
  blockerCount: number;
  open: boolean;
  onToggle: () => void;
  /** id of the panel this button shows. */
  controls: string;
}) {
  const { t } = useI18n();
  const [label, amount] =
    type === "sell"
      ? [t("deal.sum.payout"), totals.payoutMinor]
      : type === "exchange"
        ? [t("deal.sum.chargesPayable"), totals.chargesMinor]
        : [t("deal.sum.payable"), totals.payableMinor];
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className="hover:bg-muted focus-visible:ring-ring flex min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-sm focus-visible:ring-2 focus-visible:outline-none"
    >
      <ChevronUp
        className={cn(
          "text-muted-foreground size-4 shrink-0 transition-transform",
          !open && "rotate-180",
        )}
        aria-hidden
      />
      <span className="min-w-0">
        <span className="text-muted-foreground block text-xs">
          {label}
          {blockerCount > 0
            ? ` · ${t("deal.sum.toComplete", { count: blockerCount })}`
            : ""}
        </span>
        <span className="num block truncate font-semibold">
          {fmtDealMoney(amount, ccy)}
        </span>
      </span>
    </button>
  );
}
