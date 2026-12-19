import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "../../components/controls";

/**
 * After a reset email is sent: takes the code from it, or the link when the
 * project emails one (a link opened on this computer continues by itself).
 */
export function WorkspaceResetEmail({
  email,
  busy,
  failure,
  notice,
  onBack,
  onContinue,
  onResend,
}: {
  email?: string;
  busy: boolean;
  failure: string;
  notice: string;
  onBack: () => void;
  /** The code or the link, as typed or pasted. */
  onContinue: (entry: string) => void;
  onResend: () => void;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [seconds, setSeconds] = useState(60);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  useEffect(() => {
    if (notice) {
      setSeconds(60);
      if (input.current) input.current.value = "";
    }
    if (failure) input.current?.select();
  }, [failure, notice]);
  const hint = email
    ? t("workspace.resetEmail.hint", { email })
    : t("workspace.error.RESET_LINK_INVALID");

  return (
    <>
      <DialogHeader className="gap-1 pr-7">
        <DialogTitle>{t("workspace.resetEmail.title")}</DialogTitle>
        <DialogDescription className="break-words">{hint}</DialogDescription>
      </DialogHeader>
      {failure && failure !== hint && (
        <p role="alert" className="text-destructive text-sm">
          {failure}
        </p>
      )}
      {notice && (
        <p role="status" className="text-muted-foreground text-sm">
          {notice}
        </p>
      )}
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && input.current) onContinue(input.current.value);
        }}
      >
        {email && (
          <fieldset disabled={busy} className="grid min-w-0 gap-2">
            <label className="grid gap-1 text-sm">
              {t("workspace.resetEmail.label")}
              <Input
                ref={input}
                required
                autoFocus
                autoComplete="one-time-code"
                spellCheck={false}
                className="font-mono"
              />
            </label>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="justify-self-start px-0"
              disabled={seconds > 0}
              onClick={onResend}
            >
              {seconds
                ? t("workspace.resetEmail.wait", { seconds })
                : t("workspace.resetEmail.resend")}
            </Button>
          </fieldset>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={onBack}
          >
            {t("common.back")}
          </Button>
          {email && (
            <Button type="submit" disabled={busy}>
              {t(busy ? "common.loading" : "common.next")}
            </Button>
          )}
        </div>
      </form>
    </>
  );
}
