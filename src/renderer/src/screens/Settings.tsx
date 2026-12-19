import { KeyboardShortcutsSection } from "../components/KeyboardShortcuts";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../components/controls";
import { useEffect, useState } from "react";
import { packLabel } from "../i18n";
import { useI18n, type Locale } from "@apollo/kit";
import { PageHeader } from "../components/PageHeader";
import type { EngineFailure, OpPayload } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { CircleHelp, FolderOpen, Trash2, Users } from "lucide-react";
import { DeleteVaultDialog } from "../components/DeleteVaultDialog";
import type { RecentVault } from "../../../shared/host-ops";
import { call, isElectron } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { AccountSection } from "../components/Account";
import { PrivacySection } from "../components/PrivacySection";
import { RiskFormsSection } from "./SettingsRisk";
import { useNavigationGuard, useRouter } from "../lib/router";
import {
  ErrorBanner,
  Field,
  SectionTitle,
  failureOf,
} from "../components/bits";
import { CustomPackDialog } from "../components/pack";
import {
  DeskRoleSection,
  KycDefaultsSection,
  SumsubSection,
} from "./SettingsKyc";
import { useKycTour } from "../tour/useKycTour";
import { CompanyDetailsSection } from "./SettingsCompany";

const PACK_FIELDS = [
  "subject.taxId",
  "subject.patronymic",
  "subject.residency",
  "tx.settlement",
  "tx.venue",
  "tx.serviceType",
  "tx.notionalQuote",
];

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

export function Settings() {
  const { t, locale } = useI18n();
  const {
    vault,
    pack,
    naming,
    settings,
    setSettings,
    refreshVault,
    closeVault,
    openVault,
    workspace,
    recents,
  } = useApp();
  const { route, navigate } = useRouter();
  useEffect(() => {
    const section = route.query.get("section");
    if (section) document.getElementById(section)?.scrollIntoView();
  }, [route.query]);
  const startKycTour = useKycTour();
  const { data: packs } = useOp(() => call("pack.list"), []);
  // Keep only intentional edits. A workspace refresh can then update other
  // fields without resetting this form or saving translated defaults as custom labels.
  const [edits, setEdits] = useState<OpPayload<"org.update">>({});
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgFailure, setOrgFailure] = useState<EngineFailure | null>(null);
  const dirty = Object.keys(edits).length > 0;
  useNavigationGuard(dirty);
  const names = naming && { ...naming, ...edits.naming };
  const canManage = !workspace || workspace.profile.role === "owner";
  const [saved, setSaved] = useState(false);
  const [packFailure, setPackFailure] = useState<EngineFailure | null>(null);
  const [switching, setSwitching] = useState(false);
  const [deleting, setDeleting] = useState<RecentVault | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [fieldEdits, setFieldEdits] = useState<Record<
    string,
    { visible: boolean; required: boolean }
  > | null>(null);

  useEffect(() => setFieldEdits(null), [pack?.id]);
  useEffect(() => {
    if (route.query.get("open") === "1") void pickAnother();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.query]);

  async function saveOrg() {
    if (!dirty || savingOrg) return;
    setOrgFailure(null);
    setSavingOrg(true);
    try {
      await call("org.update", edits);
      await refreshVault();
      setEdits({});
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setOrgFailure(failureOf(err));
    } finally {
      setSavingOrg(false);
    }
  }
  async function changeLocale(l: Locale) {
    await setSettings({ locale: l });
    if (vault && !workspace) {
      await call("org.update", { locale: l });
      await refreshVault();
    }
  }
  async function pickAnother() {
    const picked = await call("host.pickFolder", {
      mode: "open",
      title: t("dialog.pickOpen"),
      buttonLabel: t("common.open"),
    });
    if (picked.path) {
      await openVault(picked.path);
      navigate("/", { replace: true });
    }
  }
  async function switchPack(id: string) {
    if (!id || id === pack?.id) return;
    setSwitching(true);
    setPackFailure(null);
    try {
      await call("pack.set", { id });
      await refreshVault();
      if (id === "CUSTOM") setCustomizeOpen(true);
    } catch (err) {
      setPackFailure(failureOf(err));
    } finally {
      setSwitching(false);
    }
  }
  async function saveFields() {
    if (!fieldEdits) return;
    setPackFailure(null);
    try {
      const fields: Record<string, { visible: boolean; required: boolean }> =
        {};
      for (const [k, v] of Object.entries(fieldEdits)) fields[k] = { ...v };
      await call("pack.override", { fields });
      setFieldEdits(null);
      await refreshVault();
    } catch (err) {
      setPackFailure(failureOf(err));
    }
  }

  return (
    <div className="desktop-settings mx-auto max-w-3xl space-y-8 p-6">
      <PageHeader title={t("settings.title")} />

      <section id="appearance">
        <SectionTitle>{t("settings.appearance")}</SectionTitle>
        <p className="text-muted-foreground mb-4 text-xs">
          {t("desktop.themeHint")}
        </p>
        <div
          className="theme-options"
          role="group"
          aria-label={t("settings.appearance")}
        >
          {(["light", "dark", "system"] as const).map((th) => (
            <button
              key={th}
              aria-pressed={(settings?.theme ?? "system") === th}
              onClick={() => void setSettings({ theme: th })}
            >
              {t(`settings.theme.${th}`)}
            </button>
          ))}
        </div>
      </section>
      <section className="max-w-xs">
        <Field label={t("settings.org.locale")} htmlFor="st-locale">
          <SelectField
            id="st-locale"
            value={locale}
            onValueChange={(value) => void changeLocale(value as Locale)}
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="hy">Հայերեն</SelectOption>
            <SelectOption value="ru">Русский</SelectOption>
            <SelectOption value="en">English</SelectOption>
          </SelectField>
        </Field>
      </section>
      {isElectron && (
        <section
          id="team"
          data-tour="team"
          className="border-border bg-card rounded-lg border p-4"
        >
          <SectionTitle>{t("workspace.title")}</SectionTitle>
          <p className="text-muted-foreground mb-3 text-sm">
            {workspace
              ? t("workspace.connected", {
                  name: workspace.profile.name,
                  role: t(`workspace.role.${workspace.profile.role}`),
                })
              : t("workspace.description")}
          </p>
          <Button onClick={() => navigate("/team")}>
            <Users aria-hidden />{" "}
            {t(
              workspace
                ? workspace.profile.role === "owner"
                  ? "workspace.team"
                  : "workspace.details"
                : "workspace.start",
            )}
          </Button>
        </section>
      )}
      <section
        id="help"
        className="border-border bg-card rounded-lg border p-4"
      >
        <SectionTitle>{t("nav.help")}</SectionTitle>
        <p className="text-muted-foreground mb-3 text-sm">
          {t("settings.help.description")}
        </p>
        <Button variant="outline" onClick={() => navigate("/help")}>
          <CircleHelp aria-hidden /> {t("settings.help.open")}
        </Button>
      </section>
      <KeyboardShortcutsSection />
      {vault && canManage ? (
        <>
          <SumsubSection
            onShowTour={() =>
              startKycTour({ seedInstalled: vault.seedInstalled })
            }
          />
          <KycDefaultsSection />
        </>
      ) : null}
      {workspace ? null : <DeskRoleSection />}
      {(!workspace || workspace.profile.role !== "operator") && (
        <RiskFormsSection />
      )}
      {canManage && (
        <>
          <section>
            <SectionTitle>{t("settings.org")}</SectionTitle>
            <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-md border p-4">
              <Field label={t("settings.org.displayName")} htmlFor="st-name">
                <Input
                  id="st-name"
                  disabled={savingOrg}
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
                  disabled={savingOrg}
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
                  disabled={savingOrg}
                  value={edits.timezone ?? vault?.timezone ?? "Asia/Yerevan"}
                  onValueChange={(value) =>
                    setEdits({ ...edits, timezone: value })
                  }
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
          </section>

          <section>
            <SectionTitle>{t("settings.naming")}</SectionTitle>
            <p className="text-muted-foreground mb-2 text-xs">
              {t("settings.naming.hint")}
            </p>
            <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-md border p-4 md:grid-cols-4">
              {names
                ? (Object.keys(names) as (keyof typeof names)[]).map((k) => (
                    <Field
                      key={k}
                      label={t(`settings.naming.${k}`)}
                      htmlFor={`nm-${k}`}
                    >
                      <Input
                        id={`nm-${k}`}
                        disabled={savingOrg}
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
            <div className="mt-3 flex items-center justify-end gap-3">
              <ErrorBanner failure={orgFailure} />
              {saved && !dirty ? (
                <span className="text-success text-xs">{t("common.done")}</span>
              ) : null}
              <Button
                disabled={!dirty || savingOrg}
                onClick={() => void saveOrg()}
              >
                {t("common.save")}
              </Button>
            </div>
          </section>

          {vault ? <CompanyDetailsSection /> : null}

          {vault && pack ? (
            <section>
              <SectionTitle>{t("settings.jurisdiction")}</SectionTitle>
              <p className="text-muted-foreground mb-2 text-xs">
                {t("settings.jurisdiction.hint")}
              </p>
              <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
                <ErrorBanner failure={packFailure} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">
                    {packLabel(pack.id, locale)} · v{pack.version}
                  </span>
                  <span className="flex-1" />
                  <SelectField
                    value={pack.id}
                    disabled={switching}
                    onValueChange={(value) => void switchPack(value)}
                    className="border-input bg-background h-8 rounded-md border px-2 text-sm"
                    aria-label={t("settings.jurisdiction.switch")}
                  >
                    {(packs ?? [{ id: pack.id } as { id: string }]).map((p) => (
                      <SelectOption key={p.id} value={p.id}>
                        {packLabel(p.id, locale)}
                      </SelectOption>
                    ))}
                  </SelectField>
                  {pack.id === "CUSTOM" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCustomizeOpen(true)}
                    >
                      {t("settings.jurisdiction.customize")}
                    </Button>
                  ) : isElectron && !workspace ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void call("host.reveal", {
                          path: `${vault.path}/config/pack.yaml`,
                        })
                      }
                    >
                      {t("settings.jurisdiction.revealPack")}
                    </Button>
                  ) : null}
                </div>
                {pack.id === "CUSTOM" ? (
                  <p className="text-muted-foreground text-xs">
                    {t("settings.jurisdiction.customizeHint")}
                  </p>
                ) : (
                  <div>
                    <p className="mb-1 text-xs font-medium">
                      {t("settings.jurisdiction.fields")}
                    </p>
                    <ul className="divide-border divide-y">
                      {PACK_FIELDS.map((key) => {
                        const current = fieldEdits?.[key] ?? {
                          visible: pack.fields[key]?.visible ?? true,
                          required: pack.fields[key]?.required ?? false,
                        };
                        return (
                          <li
                            key={key}
                            className="flex items-center gap-4 py-1.5 text-sm"
                          >
                            <span className="flex-1 text-sm">
                              {t(
                                {
                                  "subject.taxId": "subjects.form.taxId",
                                  "subject.patronymic":
                                    "subjects.form.patronymic",
                                  "subject.residency":
                                    "subjects.form.residency",
                                  "tx.settlement": "tx.form.settlement",
                                  "tx.venue": "tx.form.venue",
                                  "tx.serviceType": "tx.form.serviceType",
                                  "tx.notionalQuote": "tx.form.notional",
                                }[key] ?? key,
                              )}
                            </span>
                            <label className="flex items-center gap-1 text-xs">
                              <Checkbox
                                checked={current.visible}
                                onCheckedChange={(v) =>
                                  setFieldEdits({
                                    ...(fieldEdits ??
                                      Object.fromEntries(
                                        PACK_FIELDS.map((k) => [
                                          k,
                                          {
                                            visible:
                                              pack.fields[k]?.visible ?? true,
                                            required:
                                              pack.fields[k]?.required ?? false,
                                          },
                                        ]),
                                      )),
                                    [key]: {
                                      ...current,
                                      visible: v === true,
                                    },
                                  })
                                }
                              />{" "}
                              {t("settings.jurisdiction.show")}
                            </label>
                            <label className="flex items-center gap-1 text-xs">
                              <Checkbox
                                checked={current.required}
                                onCheckedChange={(v) =>
                                  setFieldEdits({
                                    ...(fieldEdits ??
                                      Object.fromEntries(
                                        PACK_FIELDS.map((k) => [
                                          k,
                                          {
                                            visible:
                                              pack.fields[k]?.visible ?? true,
                                            required:
                                              pack.fields[k]?.required ?? false,
                                          },
                                        ]),
                                      )),
                                    [key]: {
                                      ...current,
                                      required: v === true,
                                    },
                                  })
                                }
                              />{" "}
                              {t("settings.jurisdiction.required")}
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                    {fieldEdits ? (
                      <div className="mt-2 flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setFieldEdits(null)}
                        >
                          {t("common.cancel")}
                        </Button>
                        <Button size="sm" onClick={() => void saveFields()}>
                          {t("common.save")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )}
                <p className="text-muted-foreground text-xs">
                  {t("settings.jurisdiction.exports")}:{" "}
                  {(pack.exports?.xlsx?.subjects ?? []).join(", ") || "—"}
                </p>
              </div>
            </section>
          ) : null}
        </>
      )}
      <section>
        <SectionTitle>
          {t(workspace ? "workspace.title" : "settings.vault")}
        </SectionTitle>
        <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4 text-sm">
          <span className="mono selectable flex-1 truncate text-xs">
            {workspace ? workspace.profile.name : vault?.path}
            {!workspace &&
            recents.some((item) => item.path === vault?.path && item.archived)
              ? ` · ${t("workspace.archived")}`
              : ""}
          </span>
          {isElectron && vault && !workspace ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void call("host.reveal", { path: vault.path })}
            >
              <FolderOpen aria-hidden /> {t("settings.vault.reveal")}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => void pickAnother()}
          >
            {t("settings.vault.switch")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              void closeVault().then(() => navigate("/", { replace: true }))
            }
          >
            {t(workspace ? "workspace.close" : "settings.vault.close")}
          </Button>
          {isElectron && vault && !workspace ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() =>
                setDeleting(
                  recents.find((item) => item.path === vault.path) ?? {
                    path: vault.path,
                    displayName: vault.displayName,
                    lastOpenedAt: "",
                  },
                )
              }
            >
              <Trash2 aria-hidden /> {t("vault.delete.action")}
            </Button>
          ) : null}
          <DeleteVaultDialog
            target={deleting}
            onOpenChange={(open) => {
              if (!open) setDeleting(null);
            }}
          />
        </div>
      </section>

      {!workspace && <AccountSection />}
      {!workspace && (
        <section>
          <SectionTitle>{t("settings.encryption")}</SectionTitle>
          <div className="border-border bg-card rounded-md border p-4 text-sm">
            <p className="text-muted-foreground">
              {t("settings.encryption.body")}
            </p>
          </div>
        </section>
      )}
      <PrivacySection />

      {pack?.id === "CUSTOM" ? (
        <CustomPackDialog
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
        />
      ) : null}
    </div>
  );
}
