import { AccountSection } from "../../components/Account";
import { DeskRoleSection } from "../SettingsKyc";
import { useSettingsAccess } from "./settings-pages";
import { TeamSection } from "./TeamSection";

/** Settings → Account: who works at this desk (local vaults only). */
export function AccountPage() {
  const { showTeam } = useSettingsAccess();
  return (
    <>
      <AccountSection />
      <DeskRoleSection />
      {showTeam ? <TeamSection /> : null}
    </>
  );
}
