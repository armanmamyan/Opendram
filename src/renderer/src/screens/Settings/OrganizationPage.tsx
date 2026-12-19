import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { EngineFailure, OpPayload } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import {
  ErrorBanner,
  Field,
  SectionTitle,
  failureOf,
} from "../../components/bits";
import { Input, SelectField, SelectOption } from "../../components/controls";
import { call } from "../../lib/casp";
import { useNavigationGuard } from "../../lib/router";
import { useApp } from "../../lib/store";
import { CompanyDetailsSection } from "../SettingsCompany";

const TIMEZONES = [
  "Asia/Yerevan",
  "Asia/Tbilisi",
  "Europe/Moscow",
  "Asia/Dubai",
  "Europe/Istanbul",
  "Europe/Berlin",
  "Europe/London",
  "UTC",
];

/** Settings → Organization: the desk's names, then its printed details. */
export function OrganizationPage() {
  const { t } = useI18n();
  const { vault, naming, refreshVault } = useApp();
  // Keep only intentional edits. A workspace refresh can then update other
  // fields without resetting this form or saving translated defaults as custom labels.
  const [edits, setEdits] = useState<OpPayload<"org.update">>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const dirty = Object.keys(edits).length > 0;
  useNavigationGuard(dirty);
  const names = naming && { ...naming, ...edits.naming };

  async function save() {
    if (!dirty || saving) return;
    setFailure(null);
    setSaving(true);
    try {
      await call("org.update", edits);
      await refreshVault();
      setEdits({});
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {/* One section: its Save button covers the names and the naming below. */}
      <section id="organization">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
          <Field label={t("settings.org.displayName")} htmlFor="st-name">
            <Input
              id="st-name"
              disabled={saving}
              value={edits.displayName ?? vault?.displayName ?? ""}
              onChange={(e) =>
                setEdits({ ...edits, displayName: e.target.value })
              }
              className="h-8"
            />
          </Field>
          <Field label={t("settings.org.legalName")} htmlFor="st-legal">
            <Input
              id="st-legal"
              disabled={saving}
              value={edits.legalName ?? vault?.legalName ?? ""}
              onChange={(e) =>
                setEdits({ ...edits, legalName: e.target.value })
              }
              className="h-8"
            />
          </Field>
          <Field label={t("settings.org.timezone")} htmlFor="st-tz">
            <SelectField
              id="st-tz"
              disabled={saving}
              value={edits.timezone ?? vault?.timezone ?? "Asia/Yerevan"}
              onValueChange={(value) => setEdits({ ...edits, timezone: value })}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              {TIMEZONES.map((z) => (
                <SelectOption key={z} value={z}>
                  {z}
                </SelectOption>
              ))}
            </SelectField>
          </Field>
        </div>

        <div className="settings-subsection">
          <SectionTitle>{t("settings.naming")}</SectionTitle>
          <p className="text-muted-foreground">{t("settings.naming.hint")}</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
            {names
              ? (Object.keys(names) as (keyof typeof names)[]).map((k) => (
                  <Field
                    key={k}
                    label={t(`settings.naming.${k}`)}
                    htmlFor={`nm-${k}`}
                  >
                    <Input
                      id={`nm-${k}`}
                      disabled={saving}
                      value={names[k]}
                      onChange={(e) =>
                        setEdits({
                          ...edits,
                          naming: { ...edits.naming, [k]: e.target.value },
                        })
                      }
                      className="h-8"
                    />
                  </Field>
                ))
              : null}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-3">
          <ErrorBanner failure={failure} />
          {saved && !dirty ? (
            <span className="text-success text-xs">{t("common.done")}</span>
          ) : null}
          <Button disabled={!dirty || saving} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </div>
      </section>

      {vault ? <CompanyDetailsSection /> : null}
    </>
  );
}
