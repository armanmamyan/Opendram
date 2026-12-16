import { KeyboardShortcutsSection } from "../components/KeyboardShortcuts";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../components/controls";
import { useEffect, useState } from "react";
import { useI18n, type Locale } from "@apollo/kit";
import { PageHeader } from "../components/PageHeader";
import type { Naming } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { FolderOpen, Users, CreditCard, Settings2 } from "lucide-react";
import { call, isElectron } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { AccountSection } from "../components/Account";
import { PrivacySection } from "../components/PrivacySection";
import { RiskFormsSection } from "./SettingsRisk";
import { useRouter } from "../lib/router";
import {
  ComingSoonDialog,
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
  const { t, setLocale } = useI18n();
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
    showWorkspace,
  } = useApp();
  const { route, navigate } = useRouter();
  useEffect(() => {
    const section = route.query.get("section");
    if (section) document.getElementById(section)?.scrollIntoView();
  }, [route.query]);
  const startKycTour = useKycTour();
  const { data: packs } = useOp(() => call("pack.list"), []);
  const [displayName, setDisplayName] = useState(vault?.displayName ?? "");
  const [legalName, setLegalName] = useState(vault?.legalName ?? "");
  const [timezone, setTimezone] = useState(vault?.timezone ?? "Asia/Yerevan");
  const [names, setNames] = useState<Naming | null>(naming);
  const [comingSoon, setComingSoon] = useState(false);
  const [saved, setSaved] = useState(false);
  const [packFailure, setPackFailure] = useState<EngineFailure | null>(null);
  const [switching, setSwitching] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [fieldEdits, setFieldEdits] = useState<Record<
    string,
    { visible: boolean; required: boolean }
  > | null>(null);

  useEffect(() => {
    setDisplayName(vault?.displayName ?? "");
    setLegalName(vault?.legalName ?? "");
    setTimezone(vault?.timezone ?? "Asia/Yerevan");
  }, [vault]);
  useEffect(() => setNames(naming), [naming]);
  useEffect(() => setFieldEdits(null), [pack?.id]);
  useEffect(() => {
    if (route.query.get("open") === "1") void pickAnother();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route.query]);

  async function saveOrg() {
    await call("org.update", {
      displayName,
      legalName,
      timezone,
      naming: names ?? undefined,
    });
    await refreshVault();
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }
  async function changeLocale(l: Locale) {
    setLocale(l);
    await setSettings({ locale: l });
    if (vault) {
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
      navigate("/");
    }
  }
  async function portal(which: "upgrade" | "adjustPlan" | "invite") {
    const r = await call("hosted.portal", { which });
    if (r.comingSoon) setComingSoon(true);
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
      <KeyboardShortcutsSection />
      {vault ? (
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
      <RiskFormsSection />

      <section>
        <SectionTitle>{t("settings.org")}</SectionTitle>
        <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-md border p-4">
          <Field label={t("settings.org.displayName")} htmlFor="st-name">
            <Input
              id="st-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-8"
            />
          </Field>
          <Field label={t("settings.org.legalName")} htmlFor="st-legal">
            <Input
              id="st-legal"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              className="h-8"
            />
          </Field>
          <Field label={t("settings.org.locale")} htmlFor="st-locale">
            <SelectField
              id="st-locale"
              value={vault?.locale ?? settings?.locale ?? "hy"}
              onValueChange={(value) => void changeLocale(value as Locale)}
              className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
            >
              <SelectOption value="hy">Հայերեն</SelectOption>
              <SelectOption value="ru">Русский</SelectOption>
              <SelectOption value="en">English</SelectOption>
            </SelectField>
          </Field>
          <Field label={t("settings.org.timezone")} htmlFor="st-tz">
            <SelectField
              id="st-tz"
              value={timezone}
              onValueChange={(value) => setTimezone(value)}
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
            ? (Object.keys(names) as (keyof Naming)[]).map((k) => (
                <Field
                  key={k}
                  label={t(`settings.naming.${k}`)}
                  htmlFor={`nm-${k}`}
                >
                  <Input
                    id={`nm-${k}`}
                    value={names[k]}
                    onChange={(e) =>
                      setNames({ ...names, [k]: e.target.value })
                    }
                    className="h-8"
                  />
                </Field>
              ))
            : null}
        </div>
        <div className="mt-3 flex items-center justify-end gap-3">
          {saved ? (
            <span className="text-success text-xs">{t("common.done")}</span>
          ) : null}
          <Button onClick={() => void saveOrg()}>{t("common.save")}</Button>
        </div>
      </section>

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
                {pack.id} · v{pack.version} · {pack.jurisdiction}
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
                    {p.id}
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
              ) : isElectron ? (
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
                              "subject.patronymic": "subjects.form.patronymic",
                              "subject.residency": "subjects.form.residency",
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

      <section>
        <SectionTitle>{t("settings.vault")}</SectionTitle>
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
            onClick={() => void closeVault().then(() => navigate("/"))}
          >
            {t("settings.vault.close")}
          </Button>
        </div>
      </section>

      {isElectron && (
        <section>
          <SectionTitle>{t("workspace.title")}</SectionTitle>
          <p className="text-muted-foreground mb-3 text-sm">
            {t("workspace.description")}
          </p>
          <Button variant="outline" onClick={showWorkspace}>
            <Users aria-hidden /> {t("workspace.manage")}
          </Button>
        </section>
      )}

      {!workspace && (
        <section id="plan" data-tour="plan-section">
          <SectionTitle>{t("settings.plan")}</SectionTitle>
          <div className="border-border bg-card rounded-md border p-4">
            <p className="flex items-center gap-2 text-sm font-medium">
              <CreditCard className="size-4" aria-hidden />{" "}
              {t("settings.plan.current")}
            </p>
            <p className="text-muted-foreground mt-1 text-sm">
              {t("settings.plan.body")}
            </p>
            <div className="mt-3 flex flex-wrap gap-2" data-tour="plan-buttons">
              <Button size="sm" onClick={() => void portal("upgrade")}>
                {t("settings.plan.upgrade")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void portal("adjustPlan")}
              >
                <Settings2 aria-hidden /> {t("settings.plan.adjust")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void portal("invite")}
              >
                <Users aria-hidden /> {t("settings.plan.invite")}
              </Button>
            </div>
          </div>
        </section>
      )}

      <section>
        <SectionTitle>{t("settings.connected")}</SectionTitle>
        <div className="border-border bg-card rounded-md border p-4 text-sm">
          <p className="text-muted-foreground">
            {t("settings.connected.body")}
          </p>
        </div>
      </section>

      <section>
        <SectionTitle>{t("settings.encryption")}</SectionTitle>
        <div className="border-border bg-card rounded-md border p-4 text-sm">
          <p className="text-muted-foreground">
            {t("settings.encryption.body")}
          </p>
        </div>
      </section>
      <PrivacySection />

      <ComingSoonDialog open={comingSoon} onOpenChange={setComingSoon} />
      {pack?.id === "CUSTOM" ? (
        <CustomPackDialog
          open={customizeOpen}
          onOpenChange={setCustomizeOpen}
        />
      ) : null}
    </div>
  );
}
