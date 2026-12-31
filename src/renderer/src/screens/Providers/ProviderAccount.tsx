import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Copy, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { aiDriver, type AiProvider } from "../../../../shared/ai";
import {
  ProviderIcon,
  aiDetail,
  aiErrorText,
  planText,
  statusText,
} from "../../components/ai";
import { ConfirmDialog } from "../../components/bits";
import { call } from "../../lib/casp";
import { ApiKeyForm } from "./ApiKeyForm";
import { SignInProgress } from "./SignInProgress";
import { signInCommand } from "./sign-in-command";

/** Who is signed in, and every way to change that. */
export function ProviderAccount({
  provider,
  onList,
}: {
  provider: AiProvider;
  onList: (list: AiProvider[]) => void;
}) {
  const { t, locale } = useI18n();
  const [keyOpen, setKeyOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const info = aiDriver(provider.driver);
  const { status, signIn, id } = provider;
  const command = signInCommand(provider);
  const fail = (err: unknown) => toast.error(aiErrorText(err, locale));
  const ready = status.state === "ready";
  const savedKey = provider.env.some((v) => v.name === info.apiKeyEnv);
  const plan = planText(provider, t);
  const detail = aiDetail(status.detail, t);
  const canSignOut =
    ready &&
    (savedKey ||
      !["opencode", "pi", "muse", "antigravity"].includes(provider.driver));

  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{t("ai.status")}</p>
      <p className="text-muted-foreground text-sm" role="status">
        {provider.enabled && ready && status.account?.email
          ? [
              t("ai.status.authenticatedAs", { email: status.account.email }),
              plan,
            ]
              .filter(Boolean)
              .join(" · ")
          : statusText(provider, t).text}
      </p>
      {provider.enabled && detail ? (
        <p className="text-destructive text-sm break-words whitespace-pre-wrap">
          {detail}
        </p>
      ) : null}

      {!provider.enabled ? null : status.state === "missing" ? (
        <div className="grid justify-items-start gap-2">
          <p className="text-muted-foreground text-sm">
            {t("ai.status.missingHint", { binary: info.binary })}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              void call("ai.install", { driver: provider.driver }).catch(fail)
            }
          >
            {t("ai.install")} <ExternalLink aria-hidden />
          </Button>
        </div>
      ) : signIn ? (
        <SignInProgress provider={provider} signIn={signIn} onList={onList} />
      ) : keyOpen ? (
        <ApiKeyForm
          provider={provider}
          onList={onList}
          onClose={() => setKeyOpen(false)}
        />
      ) : (
        <>
          {info.signIn === "terminal" && status.state === "signedOut" ? (
            <div className="grid gap-2">
              <p className="text-muted-foreground text-sm">
                {t("ai.signIn.terminal", { name: info.label })}
              </p>
              <div className="bg-muted/50 flex items-center justify-between gap-2 rounded-md border py-1 pr-1 pl-3">
                <code className="min-w-0 text-xs break-all">{command}</code>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("ai.signIn.copy")}
                  title={t("ai.signIn.copy")}
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(command)
                      .then(() => toast.success(t("ai.signIn.copied")))
                  }
                >
                  <Copy aria-hidden />
                </Button>
              </div>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {info.signIn !== "terminal" && !savedKey ? (
              <Button
                size="sm"
                variant={ready ? "outline" : "default"}
                onClick={() =>
                  void call("ai.auth.start", { id }).then(onList, fail)
                }
              >
                {ready ? null : <ProviderIcon driver={provider.driver} />}
                {ready
                  ? t("ai.signIn.again")
                  : t("ai.signIn", { account: info.account })}
              </Button>
            ) : null}
            {info.apiKeyEnv ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setKeyOpen(true)}
              >
                {t("ai.key.use")}
              </Button>
            ) : null}
            {canSignOut ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSigningOut(true)}
              >
                {t("ai.signOut")}
              </Button>
            ) : null}
          </div>
        </>
      )}
      <ConfirmDialog
        open={signingOut}
        onOpenChange={setSigningOut}
        title={t("ai.signOut.title", { name: provider.label })}
        body={savedKey ? undefined : t("ai.signOut.body")}
        confirmLabel={t("ai.signOut")}
        onConfirm={async () => onList(await call("ai.auth.signOut", { id }))}
      />
    </div>
  );
}
