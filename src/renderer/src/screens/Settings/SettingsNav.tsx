import { useI18n } from "@apollo/kit";
import { ChevronRight } from "lucide-react";
import { Link } from "../../lib/router";
import type { SettingsGroup, SettingsPageId } from "./settings-pages";

/** The list of Settings pages: a column beside the page, a row when narrow. */
export function SettingsNav({
  groups,
  current,
}: {
  groups: SettingsGroup[];
  current: SettingsPageId;
}) {
  const { t } = useI18n();
  return (
    <nav className="settings-nav" aria-label={t("settings.title")}>
      {groups.map((group) =>
        group.pages.length > 0 ? (
          <div
            key={group.id}
            role="group"
            aria-labelledby={`settings-nav-${group.id}`}
            className="settings-nav-group"
          >
            <p id={`settings-nav-${group.id}`} className="settings-nav-label">
              {group.label}
            </p>
            {group.pages.map((page) => (
              <Link
                key={page.id}
                to={`/settings/${page.id}`}
                aria-current={page.id === current ? "page" : undefined}
              >
                {page.label}
              </Link>
            ))}
          </div>
        ) : null,
      )}
      <div className="settings-nav-foot">
        <Link to="/help">
          {t("nav.help")}
          <ChevronRight aria-hidden />
        </Link>
      </div>
    </nav>
  );
}
