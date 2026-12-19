import { useI18n } from "@apollo/kit";
import { enumLabel } from "../../../i18n";
import { useLocale } from "../../../components/bits";

const TONE: Record<string, string> = {
  settled: "positive",
  partial: "info",
  pending: "neutral",
  none: "neutral",
  failed: "critical",
};

/** Settlement pill for one movement or the whole transaction. */
export function SettlementStatus({ status }: { status: string }) {
  const { t } = useI18n();
  const locale = useLocale();
  return (
    <span className="desktop-status" data-tone={TONE[status] ?? "neutral"}>
      {status === "none"
        ? t("deal.detail.notSettled")
        : enumLabel(status, locale)}
    </span>
  );
}
