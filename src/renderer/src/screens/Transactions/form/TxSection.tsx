import type { ReactNode } from "react";
import { cn } from "@apollo/ui";

/** One numbered step of the transaction form. */
export function TxSection({
  step,
  title,
  hint,
  children,
  className,
  tourId,
}: {
  step: number;
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  tourId?: string;
}) {
  return (
    <section
      className="border-border bg-card rounded-md border"
      aria-labelledby={`tx-step-${step}`}
      data-tour={tourId}
    >
      <header className="border-border/60 flex items-baseline gap-3 border-b px-4 py-3">
        <span
          className="bg-muted text-muted-foreground num flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
          aria-hidden
        >
          {step}
        </span>
        <div className="min-w-0">
          <h2 id={`tx-step-${step}`} className="text-sm font-semibold">
            {title}
          </h2>
          {hint ? (
            <p className="text-muted-foreground text-xs">{hint}</p>
          ) : null}
        </div>
      </header>
      <div
        className={cn("grid grid-cols-2 gap-3 p-4 @xl:grid-cols-4", className)}
      >
        {children}
      </div>
    </section>
  );
}
