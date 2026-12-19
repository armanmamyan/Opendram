import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import { DESK_ROLES, type DeskRole } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";

import { call, errorText } from "../../lib/casp";
import { useApp } from "../../lib/store";
import { Field, SectionTitle } from "../../components/bits";
import { Input } from "../../components/controls";

/**
 * The local vault's account: name (the Operator on new transactions) and
 * desk role, which main stamps on KYC events and bookings. With no vault
 * open, only the per-install role.
 */
export function DeskRoleSection() {
  const { t, locale } = useI18n();
  const { vault, settings, setSettings, refreshVault } = useApp();
  const account = vault?.localUser ?? null;
  const [firstName, setFirstName] = useState(account?.firstName ?? "");
  const [lastName, setLastName] = useState(account?.lastName ?? "");
  const [role, setRole] = useState<DeskRole>(
    account?.role ?? settings?.deskRole ?? "owner",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Follow the saved account (another vault, or a save elsewhere).
  useEffect(() => {
    setFirstName(account?.firstName ?? "");
    setLastName(account?.lastName ?? "");
    if (account) setRole(account.role);
  }, [account?.firstName, account?.lastName, account?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed =
    !account ||
    firstName.trim() !== account.firstName ||
    lastName.trim() !== account.lastName ||
    role !== account.role;
  const ready = Boolean(firstName.trim() && lastName.trim());

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    try {
      await call("vault.localUser.set", {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        role,
      });
      await refreshVault();
      toast.success(t("settings.localUser.saved"));
    } catch (err) {
      setError(errorText(err, locale));
    } finally {
      setBusy(false);
    }
  }

  const roles = (
    current: DeskRole,
    pick: (r: DeskRole) => void,
    label: string,
  ) => (
    <div className="theme-options" role="radiogroup" aria-label={label}>
      {DESK_ROLES.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={current === r}
          aria-pressed={current === r}
          onClick={() => pick(r)}
        >
          {t(`workspace.role.${r}`)}
        </button>
      ))}
    </div>
  );

  if (!vault)
    return (
      <section id="desk-role" data-tour="desk-role">
        <SectionTitle>{t("settings.kyc.role.title")}</SectionTitle>
        <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
          <p className="text-muted-foreground text-xs">
            {t("settings.kyc.role.hint")}
          </p>
          {roles(
            settings?.deskRole ?? "owner",
            (r) => void setSettings({ deskRole: r }),
            t("settings.kyc.role.title"),
          )}
        </div>
      </section>
    );

  return (
    <section id="desk-role" data-tour="desk-role">
      <SectionTitle>{t("settings.localUser.title")}</SectionTitle>
      <form
        className="border-border bg-card space-y-3 rounded-md border p-4 text-sm"
        onSubmit={(e) => void save(e)}
      >
        <p className="text-muted-foreground text-xs">
          {account
            ? t("settings.localUser.hint")
            : t("settings.localUser.setup")}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("firstRun.account.firstName")} htmlFor="st-first">
            <Input
              id="st-first"
              value={firstName}
              disabled={busy}
              maxLength={80}
              autoComplete="given-name"
              onChange={(e) => setFirstName(e.target.value)}
            />
          </Field>
          <Field label={t("firstRun.account.lastName")} htmlFor="st-last">
            <Input
              id="st-last"
              value={lastName}
              disabled={busy}
              maxLength={80}
              autoComplete="family-name"
              onChange={(e) => setLastName(e.target.value)}
            />
          </Field>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium">{t("firstRun.account.role")}</p>
          <p className="text-muted-foreground text-xs">
            {t("settings.kyc.role.hint")}
          </p>
          {roles(role, setRole, t("firstRun.account.role"))}
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={busy || !ready || !changed}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </section>
  );
}
