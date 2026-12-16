import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { call, errorText } from "../../lib/casp";
import { useApp } from "../../lib/store";

const AUTH_ERROR_KEYS = {
  NOT_CONFIGURED: "auth.err.NOT_CONFIGURED",
  REFRESH_EXPIRED: "auth.err.REFRESH_EXPIRED",
  STATE_MISMATCH: "auth.err.STATE_MISMATCH",
} as const;

function signInFailure(
  t: (key: string, vars?: Record<string, string | number>) => string,
  lastError: string,
): string {
  const key = AUTH_ERROR_KEYS[lastError as keyof typeof AUTH_ERROR_KEYS];
  return key ? t(key) : t("firstRun.signIn.error", { error: lastError });
}

export function SignInActions({ showSignUp = true }: { showSignUp?: boolean }) {
  const { auth, refreshAuth } = useApp();
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const pending = busy || !auth?.initialized || auth.state === "signingIn";

  async function signIn(mode: "signIn" | "signUp") {
    setBusy(true);
    try {
      const status = await call("auth.signIn", { mode });
      await refreshAuth();
      if (status.state !== "signedIn" && status.lastError) {
        toast.error(signInFailure(t, status.lastError));
      }
    } catch (error) {
      toast.error(errorText(error, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {showSignUp ? (
        <Button
          size="sm"
          disabled={pending}
          onClick={() => void signIn("signUp")}
        >
          {t("firstRun.signUp.button")}
        </Button>
      ) : null}
      <Button
        size="sm"
        variant={showSignUp ? "outline" : "default"}
        disabled={pending}
        onClick={() => void signIn("signIn")}
      >
        {pending ? t("firstRun.signIn.working") : t("firstRun.signIn.button")}
      </Button>
    </div>
  );
}
