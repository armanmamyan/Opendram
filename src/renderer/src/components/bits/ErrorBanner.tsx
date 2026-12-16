import { useEffect, useRef } from "react";
import type { EngineFailure } from "@apollo/engine/protocol";
import { useI18n } from "@apollo/kit";
import { cn } from "@apollo/ui";
import { AlertTriangle } from "lucide-react";
import { failureMessage } from "../../lib/casp";
import { useLocale } from "./useLocale";

/** Focusable error summary; the first field link gets focus after failed submit. */
export function ErrorBanner({
  failure,
  message,
  className,
}: {
  failure?: EngineFailure | null;
  message?: string | null;
  className?: string;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const text = failure ? failureMessage(failure, locale) : message;
  useEffect(() => {
    if (text) ref.current?.focus();
  }, [text]);
  if (!text) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className={cn(
        "border-destructive/40 bg-destructive/10 text-destructive flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">{t("common.errorTitle")}</p>
        <p>
          {text}
          {failure?.field ? (
            <span className="text-muted-foreground"> · {failure.field}</span>
          ) : null}
        </p>
      </div>
    </div>
  );
}
