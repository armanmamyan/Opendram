import { useEffect } from "react";
import { KeyboardShortcutsSection } from "../../components/KeyboardShortcuts";
import { PageHeader } from "../../components/PageHeader";
import { useRouter } from "../../lib/router";
import { ProvidersPage } from "../Providers";
import { AccountPage } from "./AccountPage";
import { CompliancePage } from "./CompliancePage";
import { GeneralPage } from "./GeneralPage";
import { JurisdictionPage } from "./JurisdictionPage";
import { OrganizationPage } from "./OrganizationPage";
import { SettingsNav } from "./SettingsNav";
import { VaultPage } from "./VaultPage";
import { resolveSettingsPage, useSettingsGroups } from "./settings-pages";

/**
 * Settings, one page per topic at `/settings/<page>`. `?section=<id>` opens
 * the page holding that section and scrolls to it.
 */
export function Settings() {
  const { route } = useRouter();
  const groups = useSettingsGroups();
  const page = resolveSettingsPage(route, groups);
  const section = route.query.get("section");

  useEffect(() => {
    if (section) document.getElementById(section)?.scrollIntoView();
    else document.getElementById("main")?.scrollTo({ top: 0 });
  }, [page.id, section]);

  return (
    <div className="settings-shell p-6">
      <div className="settings-layout" data-page={page.id}>
        <SettingsNav groups={groups} current={page.id} />
        <div className="settings-page" key={page.id}>
          <PageHeader title={page.label} description={page.description} />
          {
            {
              general: <GeneralPage />,
              shortcuts: <KeyboardShortcutsSection />,
              account: <AccountPage />,
              providers: <ProvidersPage />,
              organization: <OrganizationPage />,
              compliance: <CompliancePage />,
              jurisdiction: <JurisdictionPage />,
              vault: <VaultPage />,
            }[page.id]
          }
        </div>
      </div>
    </div>
  );
}
