import { useId, useState } from "react";
import { useI18n } from "@apollo/kit";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { AiProvider, AiSignIn } from "../../../../shared/ai";
import { aiErrorText } from "../../components/ai";
import { Input } from "../../components/controls";
import { call } from "../../lib/casp";

/** A sign-in under way: what to do in the browser, and the code if asked. */
export function SignInProgress({
  provider,
  signIn,
  onList,
}: {
  provider: AiProvider;
  signIn: AiSignIn;
  onList: (list: AiProvider[]) => void;
}) {
  const { t, locale } = useI18n();
  const codeId = useId();
  const [code, setCode] = useState("");
  const fail = (err: unknown) => toast.error(aiErrorText(err, locale));
  const { id } = provider;
  return (
    <div className="bg-muted/50 grid gap-3 rounded-md border p-3">
      <p className="flex items-center gap-2 text-sm" role="status">
        <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
        {t(
          signIn.phase === "waiting" && signIn.needsCode
            ? "ai.signIn.waitingCode"
            : `ai.signIn.${signIn.phase}`,
        )}
      </p>
      {signIn.phase === "waiting" && signIn.needsCode ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            call("ai.auth.code", { id, code }).then(() => setCode(""), fail);
          }}
        >
          <Input
            id={codeId}
            value={code}
            required
            autoComplete="off"
            spellCheck={false}
            aria-label={t("ai.signIn.code")}
            placeholder={t("ai.signIn.code")}
            className="font-mono text-xs"
            onChange={(e) => setCode(e.target.value)}
          />
          <Button type="submit" disabled={!code.trim()}>
            {t("ai.signIn.submit")}
          </Button>
        </form>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {signIn.url ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void call("ai.auth.open", { id }).catch(fail)}
          >
            {t("ai.signIn.open")}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void call("ai.auth.cancel", { id }).then(onList, fail)}
        >
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
