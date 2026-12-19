import { useEffect, useRef } from "react";
import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import { errorText } from "../lib/casp";
import { useApp } from "../lib/store";
import { useRouter } from "../lib/router";
import { WorkspaceDialog } from "../screens/Workspace/WorkspaceDialog";
import { FirstRun } from "../screens/FirstRun";
import { useTour } from "../tour/useTour";
import { Screen } from "./Screen";
import { Shell } from "./Shell";

export function Gate() {
  const {
    ready,
    vault,
    workspace,
    settings,
    engineCrashed,
    pendingDeepLink,
    clearDeepLink,
    openVault,
  } = useApp();
  const { navigate, route, resetHistory } = useRouter();
  const { t, locale } = useI18n();
  const startTour = useTour();
  const tourStarted = useRef(false);
  const sessionKey = vault
    ? `${workspace?.project ?? "local"}:${workspace?.profile.email ?? ""}:${vault.vaultId}`
    : null;
  const lastSession = useRef(sessionKey);

  // Back/forward must not cross into the previous vault or the start screen.
  useEffect(() => {
    if (lastSession.current === sessionKey) return;
    lastSession.current = sessionKey;
    resetHistory();
  }, [sessionKey, resetHistory]);

  useEffect(() => {
    if (engineCrashed) toast.error(t("engine.crashed"));
  }, [engineCrashed, t]);

  useEffect(() => {
    if (!pendingDeepLink) return;
    clearDeepLink();
    void openVault(pendingDeepLink)
      .then(() => {
        toast.success(t("deeplink.opened"));
        navigate("/", { replace: true });
      })
      .catch((e: unknown) => toast.error(errorText(e, locale)));
  }, [pendingDeepLink, clearDeepLink, openVault, navigate, t, locale]);

  // Auto-start the tour once after first vault creation, or on ?tour=1.
  useEffect(() => {
    if (!vault) return;
    const wants = route.query.get("tour") === "1";
    if (wants) {
      navigate("/", { replace: true });
      startTour({ seedInstalled: vault.seedInstalled });
      return;
    }
    if (
      !vault.tourCompleted &&
      !tourStarted.current &&
      route.query.get("fresh") === "1"
    ) {
      tourStarted.current = true;
      navigate("/", { replace: true });
      setTimeout(() => startTour({ seedInstalled: vault.seedInstalled }), 400);
    }
  }, [vault, route.query, navigate, startTour]);

  if (!ready)
    return (
      <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
        {t("common.loading")}
      </div>
    );

  const needsFirstRun = !vault || !settings?.locale;
  if (needsFirstRun) {
    return (
      <>
        <WorkspaceDialog />
        <FirstRun
          onDone={({ startTour: fresh }) => {
            navigate(fresh ? "/?fresh=1" : "/", { replace: true });
          }}
        />
      </>
    );
  }

  return (
    <>
      <WorkspaceDialog />
      <Shell key={sessionKey}>
        <Screen />
      </Shell>
    </>
  );
}
