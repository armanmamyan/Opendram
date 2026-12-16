import { AlertTriangle, Loader2, RefreshCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "./i18n";
import type { OpErrorCode } from "./mock-errors";

const codeMessage: Record<OpErrorCode, string> = {
  NETWORK_TIMEOUT: "ui.err.NETWORK_TIMEOUT",
  UPSTREAM_UNAVAILABLE: "ui.err.UPSTREAM_UNAVAILABLE",
  CONFLICT_STALE: "ui.err.CONFLICT_STALE",
  RATE_LIMITED: "ui.err.RATE_LIMITED",
  STEP_UP_CANCELLED: "ui.err.STEP_UP_CANCELLED",
  STEP_UP_FAILED: "ui.err.STEP_UP_FAILED",
};

/**
 * Inline failure state for an action the user attempted: what failed, why, that
 * nothing was written, and a single obvious retry control (spec §12 error UX).
 */
export function ActionErrorBanner({
  title,
  code,
  detail,
  onRetry,
  onDismiss,
  retrying,
  className,
}: {
  title: string;
  code: OpErrorCode;
  detail?: string | undefined;
  onRetry?: (() => void) | undefined;
  onDismiss?: (() => void) | undefined;
  retrying?: boolean | undefined;
  className?: string | undefined;
}) {
  const t = useT();
  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "border-destructive/35 bg-destructive/8 space-y-2 rounded-sm border p-3",
        className,
      )}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle
          className="text-destructive mt-0.5 size-4 shrink-0"
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-destructive text-sm font-medium">{title}</p>
          <p className="text-muted-foreground mt-0.5 text-xs">
            {detail ?? t(codeMessage[code])}
          </p>
          <p className="text-muted-foreground mt-1 text-[11px]">
            {t("ui.err.nothingChanged")}
          </p>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t("ui.err.dismiss")}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground font-mono text-[10px] tracking-tight">
          {t("ui.err.code", { code })}
        </span>
        {onRetry ? (
          <Button
            size="sm"
            variant="outline"
            onClick={onRetry}
            disabled={retrying}
          >
            {retrying ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCcw className="size-3.5" />
            )}
            {retrying ? t("ui.err.retrying") : t("ui.err.retry")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
