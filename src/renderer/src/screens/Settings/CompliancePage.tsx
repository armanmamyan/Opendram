import { useApp } from "../../lib/store";
import { useKycTour } from "../../tour/useKycTour";
import { KycDefaultsSection, SumsubSection } from "../SettingsKyc";
import { RiskFormsSection } from "../SettingsRisk";
import { useSettingsAccess } from "./settings-pages";

/** Settings → Compliance: KYC provider, default method and risk forms. */
export function CompliancePage() {
  const { vault } = useApp();
  const { showKyc, showRisk } = useSettingsAccess();
  const startKycTour = useKycTour();
  return (
    <>
      {vault && showKyc ? (
        <>
          <SumsubSection
            onShowTour={() =>
              startKycTour({ seedInstalled: vault.seedInstalled })
            }
          />
          <KycDefaultsSection />
        </>
      ) : null}
      {showRisk ? <RiskFormsSection /> : null}
    </>
  );
}
