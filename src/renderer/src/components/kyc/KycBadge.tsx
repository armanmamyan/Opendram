import { useI18n } from "@apollo/kit";
import { Pill } from "../bits";

/** KYC pill; an override reads "approved (overridden)", never a plain GREEN. */
export function KycBadge({
  status,
  overridden,
}: {
  status: string;
  overridden?: boolean;
}) {
  const { t } = useI18n();
  if (status === "approved" && overridden)
    return (
      <span
        className="desktop-status"
        data-tone="info"
        title={t("kyc.panel.overridden")}
      >
        {t("kyc.panel.overridden")}
      </span>
    );
  return <Pill kind="kyc" value={status} />;
}
