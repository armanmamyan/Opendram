import { useState, type FormEvent } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { call } from "../../lib/casp";
import { workspaceErrorText } from "../../lib/workspace-error";
import { validScopedPat } from "../../../../shared/workspace";
import { SupabaseSetupToken } from "./SupabaseSetupToken";

/**
 * Owner maintenance: whether reset emails carry a code or a link. Codes need
 * the project's own SMTP, so the link stays the default.
 */
export function ResetEmailDialog({
  project,
  open,
  onOpenChange,
}: {
  project: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"code" | "link">("code");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [applied, setApplied] = useState<"code" | "link" | null>(null);

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      setFailure("");
      setApplied(null);
      setMode("code");
    }
    onOpenChange(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const token = String(new FormData(form).get("token") ?? "").trim();
    // The token is never kept in the page once it has been read.
    form.reset();
    if (!validScopedPat(token))
      return setFailure(t("workspace.error.INVALID_SCOPED_PAT"));
    setBusy(true);
    setFailure("");
    try {
      await call("workspace.resetEmail", { project, token, mode });
      setApplied(mode);
    } catch (err) {
      setFailure(workspaceErrorText(err, t));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90vh] max-w-lg grid-cols-[minmax(0,1fr)] overflow-y-auto">
        <DialogHeader className="gap-1 pr-7">
          <DialogTitle>{t("workspace.resetMode")}</DialogTitle>
          <DialogDescription>{t("workspace.resetMode.hint")}</DialogDescription>
        </DialogHeader>
        {failure && (
          <p role="alert" className="text-destructive text-sm">
            {failure}
          </p>
        )}
        {applied ? (
          <>
            <p role="status" className="bg-muted rounded-md p-3 text-sm">
              {t(`workspace.resetMode.${applied}.applied`)}
            </p>
            <SupabaseSetupToken mode="done" />
            <div className="flex justify-end">
              <Button onClick={() => close(false)}>{t("common.close")}</Button>
            </div>
          </>
        ) : (
          <form className="grid gap-3" onSubmit={submit}>
            <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm">
              <div className="grid gap-2">
                {(["code", "link"] as const).map((option) => (
                  <label key={option} className="flex items-start gap-2">
                    <input
                      type="radio"
                      name="resetMode"
                      className="mt-1"
                      checked={mode === option}
                      onChange={() => setMode(option)}
                    />
                    <span>
                      <span className="block font-medium">
                        {t(`workspace.resetMode.${option}`)}
                      </span>
                      <span className="text-muted-foreground block text-xs leading-relaxed">
                        {t(`workspace.resetMode.${option}.hint`)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
              <SupabaseSetupToken mode="auth" />
            </fieldset>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => close(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {t(busy ? "common.loading" : "workspace.resetMode.apply")}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
