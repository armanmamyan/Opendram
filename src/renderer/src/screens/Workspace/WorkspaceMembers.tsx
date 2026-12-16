import { useEffect, useState, type FormEvent } from "react";
import { useI18n } from "@apollo/kit";
import { DESK_ROLES, type DeskRole } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { Input, SelectField, SelectOption } from "../../components/controls";
import { call, CaspError } from "../../lib/casp";
import type { WorkspaceRoster } from "../../../../shared/workspace";
import type { HostOps } from "../../../../shared/host-ops";

export function WorkspaceMembers() {
  const { t } = useI18n();
  const [roster, setRoster] = useState<WorkspaceRoster | null>(null);
  const [role, setRole] = useState<DeskRole>("operator");
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void call("workspace.roster")
      .then(setRoster)
      .catch(() => setError(t("workspace.failed")));
  }, [t]);

  async function change(action: HostOps["workspace.members"]["payload"]) {
    setBusy(true);
    setError("");
    setInvite("");
    try {
      const link = await call("workspace.members", action);
      if (link) setInvite(link);
      setRoster(await call("workspace.roster"));
    } catch (err) {
      const code = err instanceof CaspError ? err.failure.detail : null;
      const label = code ? `workspace.error.${code}` : "";
      const translated = label ? t(label) : "";
      setError(
        translated && translated !== label ? translated : t("workspace.failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    void change({ action: "invite", email, role });
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {roster && (
        <>
          <form
            className="flex flex-wrap items-end gap-2"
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
            <label className="grid max-w-44 gap-1 text-sm">
              {t("workspace.seats")} · {roster.occupied}/{roster.seatLimit}
              <Input
                key={roster.seatLimit}
                type="number"
                name="limit"
                defaultValue={roster.seatLimit}
                required
                min={roster.occupied}
                max={2147483647}
              />
            </label>
            <Button variant="outline" size="sm" disabled={busy}>
              {t("workspace.saveSeats")}
            </Button>
          </form>
          <ul className="border-border divide-y rounded-md border">
            {roster.members.map((member) => (
              <li
                key={member.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 p-2 text-sm"
              >
                <span className="min-w-0 break-all">{member.email}</span>
                <div className="flex flex-wrap justify-end gap-1">
                  <SelectField
                    value={member.role}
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
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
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
                    onClick={() =>
                      void change({ action: "removeMember", id: member.id })
                    }
                  >
                    {t("workspace.remove")}
                  </Button>
                </div>
              </li>
            ))}
            {roster.invites.map((pending) => (
              <li
                key={pending.id}
                className="flex flex-wrap items-center justify-between gap-2 p-2 text-sm"
              >
                <span>
                  {pending.email} · {t("workspace.pending")}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void change({ action: "cancelInvite", id: pending.id })
                  }
                >
                  {t("common.cancel")}
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={submitInvite}
          >
            <label className="grid min-w-40 flex-1 gap-1 text-sm">
              {t("workspace.email")}
              <Input type="email" name="email" required />
            </label>
            <label className="grid gap-1 text-sm">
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
            <Button disabled={busy || roster.occupied >= roster.seatLimit}>
              {t("workspace.invite")}
            </Button>
          </form>
        </>
      )}
      {invite && (
        <label className="grid gap-1 text-sm">
          {t("workspace.share")}
          <Input
            value={invite}
            readOnly
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
}
