import {
  Circle,
  CircleCheck,
  CircleX,
  Clock3,
  Minus,
  TriangleAlert,
} from "lucide-react";
import { useI18n } from "@apollo/kit";
import type { OrderListItem } from "@apollo/engine";
import { useLocale } from "../../components/bits";
import { enumLabel } from "../../i18n";
import { fmtDateTime } from "../../lib/format";
import { useRouter } from "../../lib/router";

export function OrderCheck({
  order: o,
  kind,
}: {
  order: OrderListItem;
  kind: "kyc" | "kyt" | "payment" | "settlement";
}) {
  const locale = useLocale();
  const { t } = useI18n();
  const { navigate } = useRouter();
  const value =
    kind === "payment"
      ? o.payment
        ? "funded"
        : o.closedAt || o.standalone
          ? null
          : "pending"
      : o[kind];
  const info = kind === "kyc" ? o.kycInfo : kind === "kyt" ? o.kytInfo : null;
  const label =
    kind === "payment"
      ? t("orders.payment")
      : kind === "settlement"
        ? t("tx.col.settlement")
        : kind.toUpperCase();
  const progress =
    kind === "settlement" && o.settlementProgress
      ? t("orders.settlement.progress", {
          settled: o.settlementProgress.settled,
          total: o.settlementProgress.total,
        })
      : null;
  const title = [
    label,
    value === "partial"
      ? t("orders.settlement.partial")
      : value
        ? enumLabel(value, locale)
        : kind === "kyt" && !o.kytApplies
          ? t("orders.detail.noKyt")
          : t("orders.notAvailable"),
    progress,
    kind === "kyt" && o.kytInfo && enumLabel(o.kytInfo.severity, locale),
    info && enumLabel(info.source, locale),
    info && fmtDateTime(info.at, locale),
    info?.reason,
  ]
    .filter(Boolean)
    .join(" · ");
  const Icon = !value
    ? Minus
    : value === "not_started"
      ? Circle
      : ["approved", "allow", "funded", "settled"].includes(value)
        ? CircleCheck
        : ["failed", "rejected", "block"].includes(value)
          ? CircleX
          : ["pending", "partial", "link_issued"].includes(value)
            ? Clock3
            : TriangleAlert;
  const color =
    Icon === CircleCheck
      ? "text-emerald-700 dark:text-emerald-400"
      : Icon === CircleX
        ? "text-destructive"
        : Icon === TriangleAlert || Icon === Clock3
          ? "text-amber-700 dark:text-amber-400"
          : "text-muted-foreground";
  const target =
    kind === "kyc"
      ? "/subjects/" + o.subjectId + "?tab=overview"
      : kind === "kyt" && o.txId
        ? "/transactions/" + o.txId + "?tab=kyt"
        : "/orders/" + o.id;
  return (
    <button
      type="button"
      className={
        "hover:bg-accent inline-flex size-7 items-center justify-center rounded-md " +
        color
      }
      title={title}
      aria-label={title}
      onClick={(e) => {
        e.stopPropagation();
        navigate(target);
      }}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}
