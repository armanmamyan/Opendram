import { useEffect, useState } from "react";
import { AlertTriangle, Inbox, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useT } from "./i18n";

/** Shimmering placeholder block. Shimmer is suppressed in reduced-motion mode. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "bg-secondary/70 relative block overflow-hidden rounded-md",
        className,
      )}
    >
      <span
        data-motion-decor="true"
        className="via-foreground/10 animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent to-transparent"
      />
    </span>
  );
}

type SkeletonVariant = "metric" | "chart" | "list" | "table" | "hero";

/** Section-shaped loading placeholder, matching the bento tile it stands in for. */
export function BentoSkeleton({
  variant = "list",
  className,
}: {
  variant?: SkeletonVariant;
  className?: string;
}) {
  const t = useT();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn("flex h-full min-h-0 w-full flex-col gap-3 p-4", className)}
    >
      <span className="sr-only">{t("ui.bento.loadingSection")}</span>
      {variant === "metric" ? (
        <>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-auto h-10 w-20" />
          <Skeleton className="h-3 w-28" />
        </>
      ) : null}

      {variant === "hero" ? (
        <>
          <Skeleton className="h-3 w-32" />
          <div className="flex items-center gap-5">
            <Skeleton className="size-24 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
          <div className="mt-auto grid grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-5 w-12" />
                <Skeleton className="h-2.5 w-16" />
              </div>
            ))}
          </div>
        </>
      ) : null}

      {variant === "chart" ? (
        <div className="flex h-full min-h-32 items-end gap-3">
          {["62%", "84%", "46%", "92%", "58%", "74%", "40%"].map((h, i) => (
            <span
              key={i}
              className="flex flex-1 items-end"
              style={{ height: h }}
            >
              <Skeleton className="h-full w-full rounded-t-sm" />
            </span>
          ))}
        </div>
      ) : null}

      {variant === "list"
        ? [0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-4/5" />
              <Skeleton className="h-2.5 w-2/5" />
            </div>
          ))
        : null}

      {variant === "table" ? (
        <>
          <Skeleton className="h-3 w-full" />
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-6 w-full" />
          ))}
        </>
      ) : null}
    </div>
  );
}

export function BentoEmpty({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex h-full flex-col items-center justify-center gap-2 px-6 py-8 text-center",
        className,
      )}
    >
      <span className="bg-secondary text-muted-foreground grid size-10 place-items-center rounded-full">
        <Inbox className="size-4" />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {body ? (
        <p className="text-muted-foreground max-w-xs text-xs">{body}</p>
      ) : null}
      {action ? <div className="mt-1.5">{action}</div> : null}
    </div>
  );
}

export function BentoError({
  title,
  body,
  onRetry,
  className,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useT();
  return (
    <div
      role="alert"
      className={cn(
        "flex h-full flex-col items-center justify-center gap-2 px-6 py-8 text-center",
        className,
      )}
    >
      <span className="bg-destructive/10 text-destructive grid size-10 place-items-center rounded-full">
        <AlertTriangle className="size-4" />
      </span>
      <p className="text-sm font-medium">{title ?? t("ui.bento.errorTitle")}</p>
      <p className="text-muted-foreground max-w-xs text-xs">
        {body ?? t("ui.bento.errorBody")}
      </p>
      {onRetry ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-1.5"
          onClick={onRetry}
        >
          <RotateCcw className="size-3.5" /> {t("ui.bento.retry")}
        </Button>
      ) : null}
    </div>
  );
}

export type SectionStatus = "loading" | "ready" | "empty" | "error";

/**
 * Prototype data gate: simulates a short fetch so skeleton, empty and error
 * states are exercised in the UI without a backend.
 */
export function useSectionStatus(delay = 600): {
  status: SectionStatus;
  reload: () => void;
} {
  const [status, setStatus] = useState<SectionStatus>("loading");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setStatus("loading");
    const t = window.setTimeout(() => setStatus("ready"), delay);
    return () => window.clearTimeout(t);
  }, [delay, nonce]);

  return { status, reload: () => setNonce((n) => n + 1) };
}
