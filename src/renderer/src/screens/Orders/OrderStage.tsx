import { useI18n } from "@apollo/kit";
import type { OrderListItem } from "@apollo/engine";

export function OrderStage({ stage }: { stage: OrderListItem["stage"] }) {
  const { t } = useI18n();
  const tone =
    stage === "blocked"
      ? "critical"
      : ["ready", "completed"].includes(stage)
        ? "positive"
        : ["kyc", "payment", "liquidity", "review"].includes(stage)
          ? "caution"
          : ["new", "processing"].includes(stage)
            ? "info"
            : "neutral";
  return (
    <span className="desktop-status" data-tone={tone}>
      {t(`orders.stage.${stage}`)}
    </span>
  );
}
