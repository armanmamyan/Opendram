import { useI18n } from "@apollo/kit";
import { ExternalLink } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";

// Match the Supabase Dashboard labels for the Management API calls in provision.ts.
// PATCH /config/auth requires both Auth config and Project settings.
const authPermissions = ["Auth config", "Project settings"];
const permissions = ["Migrations", ...authPermissions, "Edge Functions"];

export function SupabaseSetupToken({
  mode,
}: {
  /** `auth` only changes Auth settings, so it needs the fewest permissions. */
  mode: "create" | "recover" | "upgrade" | "auth" | "done";
}) {
  const { t } = useI18n();
  const id = useId();
  const settings = (
    <Button
      type="button"
      variant="link"
      size="sm"
      className="h-auto px-0 py-0 text-xs"
      onClick={() =>
        void call("host.openExternal", {
          url: "https://supabase.com/dashboard/account/tokens",
        })
      }
    >
      {t("workspace.openTokens")}
      <ExternalLink aria-hidden />
    </Button>
  );

  if (mode === "done")
    return (
      <div className="bg-muted flex flex-wrap items-center justify-between gap-2 rounded-md p-3 text-sm">
        {t("workspace.revokePat")}
        {settings}
      </div>
    );

  return (
    <div className="grid min-w-0 gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id}>{t("workspace.token")}</label>
        {settings}
      </div>
      <div
        id={id + "-help"}
        className="text-muted-foreground grid gap-1.5 text-xs"
      >
        <p>{t("workspace.tokenHint")}</p>
        <ul className="text-foreground flex flex-wrap gap-1" lang="en">
          {(mode === "auth" ? authPermissions : permissions).map(
            (permission) => (
              <li className="bg-muted rounded px-2 py-1" key={permission}>
                {permission}
              </li>
            ),
          )}
          {mode !== "upgrade" && mode !== "auth" && (
            <li className="bg-muted rounded px-2 py-1">
              Edge function secrets
            </li>
          )}
        </ul>
        <p>{t("workspace.tokenPrivacy")}</p>
      </div>
      <Input
        required
        id={id}
        aria-describedby={id + "-help"}
        type="password"
        name="token"
        placeholder="sbp_fc…"
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  );
}
