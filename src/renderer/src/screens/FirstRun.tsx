import { BrandLogo } from "../components/BrandLogo";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../components/controls";
import { useEffect, useState } from "react";
import { packLabel } from "../i18n";
import { useI18n, type Locale } from "@apollo/kit";
import {
  DEFAULT_TIMEZONE,
  DESK_ROLES,
  type DeskRole,
} from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import {
  FolderOpen,
  FolderPlus,
  Languages,
  Users,
  Link2,
  Cloud,
  Laptop,
  ChevronRight,
  HardDrive,
  Trash2,
} from "lucide-react";
import type {
  SavedWorkspaceInfo,
  WorkspaceSetupDraft,
} from "../../../shared/workspace";
import { connectionKey } from "../../../shared/workspace";
import { call, isElectron } from "../lib/casp";
import { useApp } from "../lib/store";
import { useVaultSwitch } from "../lib/useVaultSwitch";
import { SetupResumeCard } from "./Workspace/SetupResumeCard";
import { DeleteVaultDialog } from "../components/DeleteVaultDialog";
import type { RecentVault } from "../../../shared/host-ops";
import { ErrorBanner, Field, failureOf } from "../components/bits";
import { UpdateNotice } from "../components/UpdateNotice";

type Step = "language" | "vault" | "account" | "org";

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
 * Language → Create or open vault → Local account (name, role) → Org name,
 * timezone, sample desk → (tour starts on the dashboard).
 */
export function FirstRun({
  onDone,
}: {
  onDone: (opts: { startTour: boolean }) => void;
}) {
  const { t, locale } = useI18n();
  const {
    host,
    recents,
    settings,
    setSettings,
    openVault,
    refreshVault,
    showWorkspace,
    workspaceDialog,
  } = useApp();
  const { openWorkspace } = useVaultSwitch();
  const [draft, setDraft] = useState<WorkspaceSetupDraft | null>(null);
  const [deleting, setDeleting] = useState<RecentVault | null>(null);
  const [workspaces, setWorkspaces] = useState<SavedWorkspaceInfo[]>([]);
  const [step, setStep] = useState<Step>(
    settings?.locale ? "vault" : "language",
  );
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, setBusy] = useState(false);

  // Local account: the Operator on this vault's transactions.
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<DeskRole>("owner");
  const accountReady = Boolean(firstName.trim() && lastName.trim());

  // Org form
  const [displayName, setDisplayName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [folderName, setFolderName] = useState("OpenDram");
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [timezone, setTimezone] = useState<string>(DEFAULT_TIMEZONE);
  const [installSeed, setInstallSeed] = useState(true);
  const [packId, setPackId] = useState("GENERIC");
  const [packOptions, setPackOptions] = useState<string[]>([
    "GENERIC",
    "AM-2026",
    "EU-MICA-2026",
    "GE-2026",
    "CUSTOM",
  ]);
  const [packMeta, setPackMeta] = useState<
    Record<string, { timezone?: string; quoteCcy?: string }>
  >({
    GENERIC: { timezone: "UTC", quoteCcy: "USD" },
    "AM-2026": { timezone: "Asia/Yerevan", quoteCcy: "AMD" },
    "EU-MICA-2026": { timezone: "UTC", quoteCcy: "EUR" },
    "GE-2026": { timezone: "Asia/Tbilisi", quoteCcy: "GEL" },
    CUSTOM: { timezone: "UTC", quoteCcy: "USD" },
  });

  useEffect(() => {
    let cancelled = false;
    call("pack.list")
      .then((packs) => {
        if (cancelled || !packs.length) return;
        // Keep jurisdiction packs easy to pick; GENERIC first as the new default.
        const ids = packs.map((p) => p.id);
        const featured = new Set(["GENERIC", "AM-2026", "GE-2026"]);
        const ordered = [
          ...ids.filter((id) => id === "GENERIC"),
          ...ids.filter((id) => id === "AM-2026"),
          ...ids.filter((id) => id === "GE-2026"),
          ...ids.filter((id) => !featured.has(id)),
        ];
        setPackOptions(ordered);
        const meta: Record<string, { timezone?: string; quoteCcy?: string }> =
          {};
        for (const p of packs) {
          meta[p.id] = {
            timezone: p.timezone,
            quoteCcy: p.quoteCcy,
          };
        }
        setPackMeta(meta);
        const selected = meta["GENERIC"] ?? packs[0];
        if (selected?.timezone) setTimezone(selected.timezone);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Saved team workspaces and an unfinished setup, refreshed whenever the
  // workspace window closes (it may have finished or discarded the setup).
  useEffect(() => {
    if (!isElectron || workspaceDialog) return;
    let cancelled = false;
    void call("workspace.draft.get")
      .then((saved) => {
        if (!cancelled) setDraft(saved);
      })
      .catch(() => undefined);
    void call("workspace.list")
      .then((list) => {
        if (!cancelled) setWorkspaces(list);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [workspaceDialog]);

  async function openSavedWorkspace(target: SavedWorkspaceInfo) {
    setFailure(null);
    setBusy(true);
    try {
      if (await openWorkspace(target)) onDone({ startTour: false });
    } finally {
      setBusy(false);
    }
  }

  function pickPack(id: string) {
    setPackId(id);
    const tz = packMeta[id]?.timezone;
    if (tz) setTimezone(tz);
  }

  async function pickLanguage(l: Locale) {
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
        name: folderName.trim() || "OpenDram",
        displayName: displayName.trim(),
        legalName: legalName.trim(),
        locale,
        timezone,
        packId,
        installSeed,
        localUser: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          role,
        },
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
      <DeleteVaultDialog
        target={deleting}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
      />
      <div
        className={`titlebar-no-drag border-border bg-card max-h-full overflow-y-auto w-full ${step === "vault" && isElectron ? "max-w-4xl" : "max-w-lg"} rounded-xl border p-7 shadow-sm`}
      >
        <div className="mb-6 flex items-center justify-between gap-3">
          <BrandLogo className="mb-2 w-44" />
          <p className="text-muted-foreground text-xs">
            {step === "vault" ? (
              <button
                onClick={() => setStep("language")}
                className="hover:underline"
              >
                {t("settings.org.locale")} · {locale.toUpperCase()}
              </button>
            ) : null}
          </p>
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
              {t(isElectron ? "firstRun.choose" : "firstRun.vault.title")}
            </h1>
            <ErrorBanner failure={failure} />
            {failure?.code === "VAULT_NEWER_THAN_ENGINE" ? (
              <UpdateNotice required />
            ) : null}
            {draft && (
              <SetupResumeCard
                draft={draft}
                disabled={busy}
                onContinue={() => showWorkspace("resume")}
                onDiscard={() =>
                  void call("workspace.draft.save", null)
                    .then(() => setDraft(null))
                    .catch(() => undefined)
                }
              />
            )}
            <div className={isElectron ? "grid gap-4 md:grid-cols-2" : ""}>
              <section className="border-border flex min-w-0 flex-col gap-3 rounded-xl border p-5">
                {isElectron && (
                  <h2 className="flex items-center gap-2 font-semibold">
                    <Laptop aria-hidden className="size-5" />
                    {t("firstRun.vault.title")}
                  </h2>
                )}
                <p className="text-muted-foreground flex-1 text-sm leading-relaxed">
                  {t("firstRun.vault.body")}
                </p>
                <Button
                  className="h-auto min-h-10 justify-start whitespace-normal text-left"
                  disabled={busy}
                  onClick={() => setStep("account")}
                >
                  <FolderPlus aria-hidden /> {t("firstRun.vault.create")}
                </Button>
                <Button
                  variant="outline"
                  className="h-auto min-h-10 justify-start whitespace-normal text-left"
                  disabled={busy}
                  onClick={() => void openExisting()}
                >
                  <FolderOpen aria-hidden /> {t("firstRun.vault.open")}
                </Button>
              </section>
              {isElectron && (
                <section className="border-border bg-muted/40 flex min-w-0 flex-col gap-3 rounded-xl border p-5">
                  <h2 className="flex items-center gap-2 font-semibold">
                    <Users aria-hidden className="size-5" />
                    {t("workspace.title")}
                  </h2>
                  <p className="text-muted-foreground flex-1 text-sm leading-relaxed">
                    {t("firstRun.teamHint")}
                  </p>
                  <Button
                    className="h-auto min-h-10 justify-start whitespace-normal text-left"
                    disabled={busy}
                    onClick={() => showWorkspace("create")}
                  >
                    <Cloud aria-hidden /> {t("workspace.create")}
                  </Button>
                  <Button
                    variant="outline"
                    className="h-auto min-h-10 justify-start whitespace-normal text-left"
                    disabled={busy}
                    onClick={() => showWorkspace("join")}
                  >
                    <Link2 aria-hidden /> {t("workspace.join")}
                  </Button>
                </section>
              )}
            </div>
            {isElectron && (
              <div className="flex justify-end">
                <Button
                  variant="link"
                  className="h-auto whitespace-normal text-right"
                  disabled={busy}
                  onClick={() => showWorkspace("signIn")}
                >
                  {t("firstRun.returning")} <ChevronRight aria-hidden />
                </Button>
              </div>
            )}
            {recents.length > 0 || workspaces.length > 0 ? (
              <div>
                <p className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">
                  {t("firstRun.vault.recent")}
                </p>
                <ul className="border-border divide-y rounded-md border">
                  {workspaces.map((target) => (
                    <li key={`workspace:${connectionKey(target)}`}>
                      <button
                        type="button"
                        disabled={busy}
                        className="hover:bg-accent/40 flex w-full items-center gap-3 px-3 py-2 text-left disabled:opacity-60"
                        onClick={() => void openSavedWorkspace(target)}
                      >
                        <Cloud
                          aria-hidden
                          className="text-muted-foreground size-4 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {target.name}
                          </span>
                          <span className="text-muted-foreground block truncate text-xs">
                            {t("firstRun.recentWorkspace")}
                            {target.email ? ` · ${target.email}` : ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                  {recents.map((r) => (
                    <li key={r.path} className="group flex items-center">
                      <button
                        type="button"
                        disabled={busy}
                        className="hover:bg-accent/40 flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left disabled:opacity-60"
                        onClick={() => void openExisting(r.path)}
                      >
                        <HardDrive
                          aria-hidden
                          className="text-muted-foreground size-4 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {r.displayName}
                            {r.archived ? ` · ${t("workspace.archived")}` : ""}
                          </span>
                          <span className="mono text-muted-foreground block truncate text-xs">
                            {r.path}
                          </span>
                        </span>
                      </button>
                      {isElectron && (
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          disabled={busy}
                          className="text-muted-foreground hover:text-destructive mr-1 size-8 shrink-0 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                          aria-label={`${t("vault.delete.action")} ${r.displayName}`}
                          title={t("vault.delete.action")}
                          onClick={() => setDeleting(r)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === "account" ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (accountReady) setStep("org");
            }}
          >
            <h1 className="text-xl font-semibold tracking-tight">
              {t("firstRun.account.title")}
            </h1>
            <p className="text-muted-foreground text-sm">
              {t("firstRun.account.hint")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("firstRun.account.firstName")} htmlFor="fr-first">
                <Input
                  id="fr-first"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoComplete="given-name"
                  maxLength={80}
                  required
                  autoFocus
                />
              </Field>
              <Field label={t("firstRun.account.lastName")} htmlFor="fr-last">
                <Input
                  id="fr-last"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  autoComplete="family-name"
                  maxLength={80}
                  required
                />
              </Field>
            </div>
            <Field label={t("firstRun.account.role")} htmlFor="fr-role">
              <SelectField
                id="fr-role"
                value={role}
                onValueChange={(value) => setRole(value as DeskRole)}
                className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
              >
                {DESK_ROLES.map((r) => (
                  <SelectOption key={r} value={r}>
                    {t(`workspace.role.${r}`)}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
            <div className="flex justify-between">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setStep("vault")}
              >
                {t("common.back")}
              </Button>
              <Button type="submit" disabled={!accountReady}>
                {t("common.next")}
              </Button>
            </div>
          </form>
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
                    {packLabel(id, locale)}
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
                onClick={() => setStep("account")}
              >
                {t("common.back")}
              </Button>
              <Button
                type="submit"
                disabled={
                  busy || !parentDir || !displayName.trim() || !accountReady
                }
              >
                {busy ? t("firstRun.creating") : t("firstRun.org.createButton")}
              </Button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}
