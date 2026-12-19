import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { call, errorText, isElectron } from "../../lib/casp";
import { useApp } from "../../lib/store";
import { SectionTitle } from "../bits";
import { SignInActions } from "./SignInActions";

export function AccountSection() {
  const { auth, refreshAuth } = useApp();
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  // Neon is offered in workspace setup only in pilot builds.
  const [neonPilot, setNeonPilot] = useState(false);
  const hasSession = Boolean(auth?.userId);
  const canSignIn =
    auth?.state !== "signedIn" && auth?.state !== "offlineGrace";

  useEffect(() => {
    if (!isElectron) return;
    let active = true;
    void call("workspace.neonPilot")
      .then((pilot) => active && setNeonPilot(pilot))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    setBusy(true);
    try {
      await call("auth.signOut");
      await refreshAuth();
    } catch (error) {
      toast.error(errorText(error, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="account">
      <SectionTitle>{t("settings.account")}</SectionTitle>
      <div className="border-border bg-card flex flex-wrap items-center gap-3 rounded-md border p-4 text-sm">
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-medium">
            {auth?.email ??
              t(
                hasSession
                  ? "settings.account.registered"
                  : "settings.account.guest",
              )}
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            {t(
              hasSession
                ? "settings.account.signOutHint"
                : neonPilot
                  ? "settings.account.guestHintNeon"
                  : "settings.account.guestHint",
            )}
          </p>
        </div>
        {canSignIn ? <SignInActions showSignUp={!hasSession} /> : null}
        {hasSession ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || auth?.state === "signingIn"}
            onClick={() => void signOut()}
          >
            <LogOut aria-hidden /> {t("settings.account.signOut")}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
