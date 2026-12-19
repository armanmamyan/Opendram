import { useApp } from "../../lib/store";
import { useEffect, useState } from "react";
import { useI18n } from "@apollo/kit";
import {
  SUMSUB_ENVIRONMENTS,
  type SumsubConnection,
  type SumsubEnvironment,
} from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call, errorText } from "../../lib/casp";
import { Checkbox, Input } from "../../components/controls";
import { ErrorBanner, Field, useLocale } from "../../components/bits";
import { enumLabel } from "../../i18n";
import { sumsubErrorText } from "../../components/kyc";

/** Spec §1.2 connect form. Also used for "Rotate keys" (prefilled, no secrets). */
export function SumsubConnectDialog({
  open,
  onOpenChange,
  existing,
  onConnected,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existing: SumsubConnection | null;
  onConnected: () => void;
}) {
  const { workspace } = useApp();
  const { t } = useI18n();
  const locale = useLocale();
  const [displayName, setDisplayName] = useState("Sumsub");
  const [environment, setEnvironment] = useState<SumsubEnvironment>("sandbox");
  const [appToken, setAppToken] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [levelName, setLevelName] = useState("");
  const [makeDefault, setMakeDefault] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDisplayName(existing?.displayName ?? "Sumsub");
    setEnvironment(existing?.environment ?? "sandbox");
    setLevelName(existing?.levelName ?? "");
    setAppToken("");
    setAppSecret("");
    setMakeDefault(!existing);
    setError(null);
  }, [open, existing]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const out = await call("kyc.sumsub.connect", {
        displayName,
        environment,
        appToken,
        appSecret,
        levelName,
        defaultForNewUsers: makeDefault,
      });
      if (!out.ok) {
        setError(sumsubErrorText(t, out, levelName));
        return;
      }
      onOpenChange(false);
      onConnected();
    } catch (err) {
      setError(errorText(err, locale));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? t("settings.kyc.sumsub.rotateTitle")
              : t("settings.kyc.sumsub.connect")}
          </DialogTitle>
          <DialogDescription>
            {t(
              workspace
                ? "workspace.sumsubKeys"
                : "settings.kyc.sumsub.keysHint",
            )}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <ErrorBanner message={error} />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("settings.kyc.sumsub.displayName")}
              htmlFor="ss-name"
            >
              <Input
                id="ss-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="h-8"
              />
            </Field>
            <Field label={t("settings.kyc.sumsub.environment")}>
              <div
                className="theme-options"
                role="radiogroup"
                aria-label={t("settings.kyc.sumsub.environment")}
              >
                {SUMSUB_ENVIRONMENTS.map((env) => (
                  <button
                    key={env}
                    type="button"
                    role="radio"
                    aria-checked={environment === env}
                    aria-pressed={environment === env}
                    onClick={() => setEnvironment(env)}
                  >
                    {enumLabel(env, locale)}
                  </button>
                ))}
              </div>
            </Field>
            <Field
              className="col-span-2"
              label={t("settings.kyc.sumsub.appToken")}
              htmlFor="ss-token"
            >
              <Input
                id="ss-token"
                value={appToken}
                autoComplete="off"
                spellCheck={false}
                placeholder={environment === "sandbox" ? "sbx:…" : "prd:…"}
                onChange={(e) => setAppToken(e.target.value)}
                className="mono h-8"
                required
              />
            </Field>
            <Field
              className="col-span-2"
              label={t("settings.kyc.sumsub.appSecret")}
              htmlFor="ss-secret"
            >
              <Input
                id="ss-secret"
                type="password"
                value={appSecret}
                autoComplete="off"
                onChange={(e) => setAppSecret(e.target.value)}
                className="mono h-8"
                required
              />
            </Field>
            <Field
              className="col-span-2"
              label={t("settings.kyc.sumsub.levelName")}
              htmlFor="ss-level"
              hint={t("settings.kyc.sumsub.levelHint")}
            >
              <Input
                id="ss-level"
                value={levelName}
                spellCheck={false}
                placeholder="basic-kyc-level"
                onChange={(e) => setLevelName(e.target.value)}
                className="mono h-8"
                required
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <Checkbox
              checked={makeDefault}
              onCheckedChange={(v) => setMakeDefault(v === true)}
            />
            {t("settings.kyc.sumsub.default")}
          </label>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? t("common.loading") : t("settings.kyc.sumsub.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
