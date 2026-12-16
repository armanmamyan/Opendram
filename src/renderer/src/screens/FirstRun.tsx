import { BrandLogo } from "../components/BrandLogo";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../components/controls";
import { useEffect, useState } from "react";
import { useI18n, type Locale } from "@apollo/kit";
import { DEFAULT_TIMEZONE } from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { FolderOpen, FolderPlus, Languages, Users } from "lucide-react";
import { call, isElectron } from "../lib/casp";
import { useApp } from "../lib/store";
import { ErrorBanner, Field, failureOf } from "../components/bits";

type Step = "language" | "vault" | "org";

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

/**
 * Language → Create or open vault → Org name, timezone,
 * sample desk → (tour starts on the dashboard).
 */
export function FirstRun({
  onDone,
}: {
  onDone: (opts: { startTour: boolean }) => void;
}) {
  const { t, locale, setLocale } = useI18n();
  const {
    host,
    recents,
    settings,
    setSettings,
    openVault,
    refreshVault,
    showWorkspace,
  } = useApp();
  const [step, setStep] = useState<Step>(
    settings?.locale ? "vault" : "language",
  );
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, setBusy] = useState(false);

  // Org form
  const [displayName, setDisplayName] = useState("My CASP");
  const [legalName, setLegalName] = useState("");
  const [folderName, setFolderName] = useState("MyDesk");
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [timezone, setTimezone] = useState<string>(DEFAULT_TIMEZONE);
  const [installSeed, setInstallSeed] = useState(true);
  const [packId, setPackId] = useState("AM-2026");
  const [packOptions, setPackOptions] = useState<string[]>([
    "AM-2026",
    "GENERIC",
    "CUSTOM",
  ]);

  useEffect(() => {
    let cancelled = false;
    call("pack.list")
      .then((packs) => {
        if (cancelled || !packs.length) return;
        setPackOptions(packs.map((p) => p.id));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  function pickPack(id: string) {
    setPackId(id);
    if (id === "AM-2026") {
      setTimezone("Asia/Yerevan");
    } else if (id === "GENERIC" || id === "CUSTOM") {
      setTimezone("UTC");
    }
  }

  async function pickLanguage(l: Locale) {
    setLocale(l);
    await setSettings({ locale: l });
    setStep("vault");
  }

  async function openExisting(path?: string) {
    setFailure(null);
    let target = path ?? null;
    if (!target) {
      const picked = await call("host.pickFolder", {
        mode: "open",
        title: t("dialog.pickOpen"),
        buttonLabel: t("common.open"),
      });
      target = picked.path;
    }
    if (!target) return;
    setBusy(true);
    try {
      await openVault(target);
      onDone({ startTour: false });
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }

  async function chooseParent() {
    const picked = await call("host.pickFolder", {
      mode: "create",
      title: t("dialog.pickCreate"),
      buttonLabel: t("dialog.createHere"),
    });
    if (picked.path) setParentDir(picked.path);
  }

  async function create() {
    if (!parentDir) return;
    setBusy(true);
    setFailure(null);
    try {
      await call("vault.create", {
        parentDir,
        name: folderName.trim() || "MyDesk",
        displayName: displayName.trim() || "My CASP",
        legalName: legalName.trim(),
        locale,
        timezone,
        packId,
        installSeed,
      });
      await refreshVault();
      onDone({ startTour: true });
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="titlebar-drag flex h-full items-center justify-center p-8">
      <div className="titlebar-no-drag border-border bg-card w-full max-w-lg rounded-xl border p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div>
            <BrandLogo className="mb-2 w-44" />
            <p className="text-muted-foreground text-xs">
              {stepIndex(step)} / 3
            </p>
          </div>
        </div>

        {step === "language" ? (
          <div className="space-y-4">
            <h1 className="text-xl font-semibold tracking-tight">
              {t("firstRun.language")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t("firstRun.languageHint")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(["hy", "ru", "en"] as Locale[]).map((l) => (
                <Button
                  key={l}
                  variant={l === locale ? "default" : "outline"}
                  className="h-12 justify-start"
                  onClick={() => void pickLanguage(l)}
                >
                  <Languages aria-hidden />{" "}
                  {l === "hy" ? "Հայերեն" : l === "ru" ? "Русский" : "English"}
                </Button>
              ))}
            </div>
            {host?.telemetryAvailable && settings?.telemetry !== false ? (
              <p className="text-muted-foreground text-xs">
                {t("firstRun.telemetryNotice")}
              </p>
            ) : null}
          </div>
        ) : null}

        {step === "vault" ? (
          <div className="space-y-4">
            <h1 className="text-xl font-semibold tracking-tight">
              {t("firstRun.vault.title")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t("firstRun.vault.body")}
            </p>
            <ErrorBanner failure={failure} />
            <div className="grid gap-2">
              <Button
                className="h-12 justify-start"
                onClick={() => setStep("org")}
              >
                <FolderPlus aria-hidden /> {t("firstRun.vault.create")}
              </Button>
              <Button
                variant="outline"
                className="h-12 justify-start"
                disabled={busy}
                onClick={() => void openExisting()}
              >
                <FolderOpen aria-hidden /> {t("firstRun.vault.open")}
              </Button>
              {isElectron && (
                <Button
                  variant="outline"
                  className="h-12 justify-start"
                  onClick={showWorkspace}
                >
                  <Users aria-hidden /> {t("workspace.title")}
                </Button>
              )}
            </div>
            {recents.length > 0 ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">
                  {t("firstRun.vault.recent")}
                </p>
                <ul className="border-border divide-y rounded-md border">
                  {recents.map((r) => (
                    <li key={r.path}>
                      <button
                        type="button"
                        className="hover:bg-accent/40 flex w-full flex-col items-start px-3 py-2 text-left"
                        onClick={() => void openExisting(r.path)}
                      >
                        <span className="text-sm font-medium">
                          {r.displayName}
                          {r.archived ? ` · ${t("workspace.archived")}` : ""}
                        </span>
                        <span className="mono text-muted-foreground truncate text-xs">
                          {r.path}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === "org" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <h1 className="text-xl font-semibold tracking-tight">
              {t("firstRun.org.title")}
            </h1>
            <ErrorBanner failure={failure} />
            <Field label={t("firstRun.org.name")} htmlFor="fr-name">
              <Input
                id="fr-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                autoFocus
              />
            </Field>
            <Field
              label={`${t("firstRun.org.legal")} (${t("common.optional")})`}
              htmlFor="fr-legal"
            >
              <Input
                id="fr-legal"
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={t("firstRun.org.folder")}
                htmlFor="fr-folder"
                hint=".opendram"
              >
                <Input
                  id="fr-folder"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  required
                />
              </Field>
              <Field label={t("firstRun.org.where")}>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full justify-start truncate"
                  onClick={() => void chooseParent()}
                >
                  <FolderOpen aria-hidden />
                  <span className="truncate">
                    {parentDir ?? t("firstRun.org.choose")}
                  </span>
                </Button>
              </Field>
            </div>
            <Field label={t("firstRun.org.jurisdiction")} htmlFor="fr-pack">
              <SelectField
                id="fr-pack"
                value={packId}
                onValueChange={(value) => pickPack(value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
              >
                {packOptions.map((id) => (
                  <SelectOption key={id} value={id}>
                    {id}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
            <Field label={t("firstRun.org.timezone")} htmlFor="fr-tz">
              <SelectField
                id="fr-tz"
                value={timezone}
                onValueChange={(value) => setTimezone(value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
              >
                {TIMEZONES.map((z) => (
                  <SelectOption key={z} value={z}>
                    {z}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={installSeed}
                onCheckedChange={(v) => setInstallSeed(v === true)}
                className="mt-0.5"
              />
              <span>{t("firstRun.org.seed")}</span>
            </label>
            <div className="flex justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep("vault")}
              >
                {t("common.back")}
              </Button>
              <Button type="submit" disabled={busy || !parentDir}>
                {busy ? t("firstRun.creating") : t("firstRun.org.createButton")}
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}

function stepIndex(step: Step): number {
  return step === "language" ? 1 : step === "vault" ? 2 : 3;
}
