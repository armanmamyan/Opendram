import { useEffect, useRef, useState, type FormEvent } from "react";
import { useI18n } from "@apollo/kit";
import { DESK_ROLES, type DeskRole } from "@apollo/engine/schema";
import { Copy, RefreshCw, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "../../components/bits";
import { Input, SelectField, SelectOption } from "../../components/controls";
import { call, errorText } from "../../lib/casp";
import { fmtDateTime } from "../../lib/format";
import type { WorkspaceRoster } from "../../../../shared/workspace";
import type { HostOps } from "../../../../shared/host-ops";

export function WorkspaceMembers({
  offline,
  disabled,
  onChanging,
}: {
  offline: boolean;
  disabled: boolean;
  onChanging: (changing: boolean) => void;
}) {
  const { t, locale } = useI18n();
  const [roster, setRoster] = useState<WorkspaceRoster | null>(null);
  const [role, setRole] = useState<DeskRole>("operator");
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<{ link: string; email: string } | null>(
    null,
  );
  const [copied, setCopied] = useState(false);
  const linkInput = useRef<HTMLInputElement>(null);
  const [remove, setRemove] = useState<
    WorkspaceRoster["members"][number] | null
  >(null);
  const [loading, setBusy] = useState(false);
  const busy = loading || offline || disabled;
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (offline) return;
    let active = true;
    setBusy(true);
    setError("");
    void call("workspace.roster")
      .then((data) => {
        if (active) setRoster(data);
      })
      .catch((err) => {
        if (active) setError(errorText(err, locale));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [locale, revision, offline]);

  useEffect(() => {
    if (invite) linkInput.current?.focus();
  }, [invite]);

  async function change(action: HostOps["workspace.members"]["payload"]) {
    if (busy) return;
    onChanging(true);
    setBusy(true);
    setError("");
    try {
      const link = await call("workspace.members", action);
      if (link) {
        const address =
          action.action === "invite"
            ? email.trim()
            : "id" in action
              ? roster?.members.find((member) => member.id === action.id)?.email
              : undefined;
        setInvite({ link, email: address ?? "" });
        setCopied(false);
        if (action.action === "invite") {
          setEmail("");
          setRole("operator");
        }
      } else if (
        action.action === "cancelInvite" ||
        action.action === "removeMember"
      ) {
        const target = (
          action.action === "cancelInvite" ? roster?.invites : roster?.members
        )?.find((item) => item.id === action.id);
        if (
          target &&
          target.email.toLowerCase() === invite?.email.toLowerCase()
        )
          setInvite(null);
      }
      setRevision((n) => n + 1);
    } catch (err) {
      setError(errorText(err, locale));
      setBusy(false);
    } finally {
      onChanging(false);
    }
  }

  function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t("workspace.error.INVALID_EMAIL"));
      return;
    }
    void change({ action: "invite", email: email.trim(), role });
  }
  async function copyLink() {
    if (!invite) return;
    setError("");
    try {
      await navigator.clipboard.writeText(invite.link);
      setCopied(true);
    } catch {
      linkInput.current?.select();
      setError(t("workspace.copyFailed"));
    }
  }
  const full = roster && roster.occupied >= roster.seatLimit;
  return (
    <div className="space-y-3 text-sm">
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{t("workspace.members")}</h3>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshCw aria-hidden /> {t("workspace.refresh")}
        </Button>
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!roster && !offline && busy && (
        <p role="status">{t("common.loading")}</p>
      )}
      {invite && (
        <section role="status" className="bg-muted space-y-2 rounded-lg p-3">
          <p className="font-medium break-words">
            {t("workspace.share", { email: invite.email })}
          </p>
          <div className="flex gap-2">
            <Input
              ref={linkInput}
              value={invite.link}
              aria-label={t("workspace.link")}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button onClick={copyLink}>
              <Copy aria-hidden />
              {t(copied ? "common.copied" : "common.copy")}
            </Button>
          </div>
          <p className="text-muted-foreground text-xs">
            {t("workspace.guide.join")}
          </p>
          <p className="text-xs">{t("workspace.linkOnce")}</p>
          <Button size="sm" variant="outline" onClick={() => setInvite(null)}>
            {t(
              copied
                ? full
                  ? "common.done"
                  : "workspace.newLink"
                : "workspace.dismissLink",
            )}
          </Button>
        </section>
      )}
      {roster && (
        <>
          {!invite && !full && (
            <form
              className="bg-muted/50 space-y-3 rounded-lg p-3"
              onSubmit={submitInvite}
            >
              <p>{t("workspace.inviteHint")}</p>
              <div className="flex flex-wrap gap-2">
                <label className="grid min-w-44 flex-1 gap-1">
                  {t("workspace.email")}
                  <Input
                    type="email"
                    name="email"
                    value={email}
                    disabled={busy}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </label>
                <label className="grid gap-1">
                  {t("workspace.role")}
                  <SelectField
                    value={role}
                    disabled={busy}
                    onValueChange={(value) => setRole(value as DeskRole)}
                  >
                    {DESK_ROLES.map((item) => (
                      <SelectOption key={item} value={item}>
                        {t(`workspace.role.${item}`)}
                      </SelectOption>
                    ))}
                  </SelectField>
                </label>
              </div>
              <p className="text-muted-foreground text-xs">
                {t(`workspace.access.${role}`)}
              </p>
              <Button disabled={busy || Boolean(full)}>
                <UserPlus aria-hidden />
                {t("workspace.invite")}
              </Button>
            </form>
          )}
          {full && !invite && (
            <p role="status">{t("workspace.error.SEAT_LIMIT_REACHED")}</p>
          )}
          <details open={Boolean(full && !invite)} className="space-y-2">
            <summary className="cursor-pointer font-medium">
              {t("workspace.seats")} · {roster.occupied}/{roster.seatLimit}
            </summary>
            <p className="text-muted-foreground text-xs">
              {t("workspace.seatHint")}
            </p>
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void change({
                  action: "seatLimit",
                  seatLimit: Number(
                    new FormData(event.currentTarget).get("limit"),
                  ),
                });
              }}
            >
              <Input
                key={roster.seatLimit}
                aria-label={t("workspace.seats")}
                type="number"
                className="max-w-24"
                name="limit"
                defaultValue={roster.seatLimit}
                required
                min={roster.occupied}
                max={2147483647}
              />
              <Button variant="outline" size="sm" disabled={busy}>
                {t("workspace.saveSeats")}
              </Button>
            </form>
          </details>
          {roster.invites.length > 0 && (
            <h4 className="font-medium">
              {t("workspace.invites")} · {roster.invites.length}
            </h4>
          )}
          {roster.invites.length > 0 && (
            <ul className="border-border divide-y rounded-lg border">
              {roster.invites.map((pending) => (
                <li
                  key={pending.id}
                  className="flex flex-wrap items-center justify-between gap-2 p-3"
                >
                  <div className="min-w-0 break-all">
                    <p>
                      {pending.email} · {t(`workspace.role.${pending.role}`)}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {t("kyc.panel.expires", {
                        when: fmtDateTime(pending.expiresAt, locale),
                      })}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      void change({ action: "cancelInvite", id: pending.id })
                    }
                  >
                    {t("workspace.revoke")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <h4 className="font-medium">
            {t("workspace.activeMembers")} · {roster.members.length}
          </h4>
          <ul className="border-border divide-y rounded-lg border">
            {roster.members.map((member) => (
              <li
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3"
              >
                <span className="min-w-0 break-all">{member.email}</span>
                <SelectField
                  value={member.role}
                  aria-label={t("workspace.role") + " · " + member.email}
                  disabled={busy}
                  onValueChange={(value) =>
                    void change({
                      action: "setRole",
                      id: member.id,
                      role: value as DeskRole,
                    })
                  }
                >
                  {DESK_ROLES.map((item) => (
                    <SelectOption key={item} value={item}>
                      {t(`workspace.role.${item}`)}
                    </SelectOption>
                  ))}
                </SelectField>
                <div className="flex w-full flex-wrap gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || !!invite}
                    onClick={() =>
                      void change({ action: "recovery", id: member.id })
                    }
                  >
                    {t("workspace.reset")}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => setRemove(member)}
                  >
                    {t("workspace.remove")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <ConfirmDialog
            open={!!remove}
            onOpenChange={(open) => {
              if (!open) setRemove(null);
            }}
            title={t("workspace.remove")}
            body={
              remove
                ? t("workspace.removeHint", { email: remove.email })
                : undefined
            }
            destructive
            confirmLabel={t("workspace.remove")}
            onConfirm={async () => {
              if (remove)
                await change({ action: "removeMember", id: remove.id });
            }}
          />
        </>
      )}
    </div>
  );
}
