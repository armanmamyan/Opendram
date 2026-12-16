import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { KeyRound, PlugZap, RefreshCw, Unplug } from "lucide-react";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { fmtDateTime } from "../../lib/format";
import {
  ConfirmDialog,
  ErrorBanner,
  SectionTitle,
  useLocale,
} from "../../components/bits";
import { EnvBadge, sumsubErrorText, useKycConfig } from "../../components/kyc";
import { SumsubConnectDialog } from "./SumsubConnectDialog";

/** Settings → Integrations → Sumsub (spec §1). Creates no users. */
export function SumsubSection({ onShowTour }: { onShowTour: () => void }) {
  const { t } = useI18n();
  const locale = useLocale();
  const { data: cfg, reload } = useKycConfig();
  const { data: keys, reload: reloadKeys } = useOp(
    () => call("kyc.sumsub.keys"),
    [],
  );
  const [connectOpen, setConnectOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conn = cfg?.sumsub ?? null;
  const active = conn?.status === "active";

  async function test() {
    setBusy(true);
    setError(null);
    try {
      const out = await call("kyc.sumsub.test");
      if (!out.ok) setError(sumsubErrorText(t, out, conn?.levelName));
      reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="sumsub" data-tour="kyc-sumsub">
      <SectionTitle>{t("settings.kyc.sumsub.title")}</SectionTitle>
      <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
        <ErrorBanner message={error} />
        {keys && !keys.encryptionAvailable ? (
          <p className="text-muted-foreground text-xs">
            {t("settings.kyc.sumsub.noKeychain")}
          </p>
        ) : null}
        {!conn ? (
          <>
            <p className="text-muted-foreground">
              {t("settings.kyc.sumsub.empty")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setConnectOpen(true)}>
                <PlugZap aria-hidden /> {t("settings.kyc.sumsub.connect")}
              </Button>
              <Button size="sm" variant="ghost" onClick={onShowTour}>
                {t("settings.kyc.sumsub.showMe")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{conn.displayName}</span>
              <EnvBadge env={conn.environment} />
              <span
                className="desktop-status"
                data-tone={active ? "positive" : "neutral"}
              >
                {active
                  ? t("settings.kyc.sumsub.active")
                  : t("settings.kyc.sumsub.disabled")}
              </span>
            </div>
            <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-muted-foreground text-xs">
                {t("settings.kyc.sumsub.token")}
              </dt>
              <dd className="mono text-xs">{conn.tokenMasked}</dd>
              <dt className="text-muted-foreground text-xs">
                {t("settings.kyc.sumsub.level")}
              </dt>
              <dd className="mono text-xs">{conn.levelName}</dd>
              <dt className="text-muted-foreground text-xs">
                {t("settings.kyc.sumsub.lastTest")}
              </dt>
              <dd className="text-xs">
                {conn.lastTest
                  ? t(
                      conn.lastTest.ok
                        ? "settings.kyc.sumsub.testOk"
                        : "settings.kyc.sumsub.testFail",
                      {
                        when: fmtDateTime(conn.lastTest.at, locale),
                      },
                    )
                  : "—"}
              </dd>
            </dl>
            {active && keys && keys.encryptionAvailable && !keys.keysPresent ? (
              <p className="text-destructive text-xs">
                {t("settings.kyc.sumsub.keysMissing")}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {active ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void test()}
                  >
                    <RefreshCw aria-hidden /> {t("settings.kyc.sumsub.test")}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setConnectOpen(true)}
                  >
                    <KeyRound aria-hidden /> {t("settings.kyc.sumsub.rotate")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDisconnectOpen(true)}
                  >
                    <Unplug aria-hidden /> {t("settings.kyc.sumsub.disconnect")}
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={() => setConnectOpen(true)}>
                  <PlugZap aria-hidden /> {t("settings.kyc.sumsub.reconnect")}
                </Button>
              )}
            </div>
            <p className="text-muted-foreground text-xs">
              {t("settings.kyc.sumsub.webhook")}
            </p>
          </>
        )}
      </div>
      <SumsubConnectDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        existing={conn}
        onConnected={() => {
          reload();
          reloadKeys();
        }}
      />
      <ConfirmDialog
        open={disconnectOpen}
        onOpenChange={setDisconnectOpen}
        title={t("settings.kyc.sumsub.disconnect")}
        body={t("settings.kyc.sumsub.disconnectBody")}
        destructive
        onConfirm={async () => {
          const out = await call("kyc.sumsub.disconnect");
          if (!out.ok) setError(sumsubErrorText(t, out));
          reload();
        }}
      />
    </section>
  );
}
