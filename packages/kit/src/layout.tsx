import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {description ? (
          <p className="text-muted-foreground mt-1 max-w-2xl text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("border-border bg-card rounded-md border", className)}
    >
      {title ? (
        <header className="border-border flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
            {description ? (
              <p className="text-muted-foreground mt-0.5 text-xs">
                {description}
              </p>
            ) : null}
          </div>
          {actions}
        </header>
      ) : null}
      {children}
    </section>
  );
}

const spanMap: Record<number, string> = {
  1: "lg:col-span-1 xl:col-span-1",
  2: "lg:col-span-2 xl:col-span-2",
  3: "lg:col-span-2 xl:col-span-3",
  4: "sm:col-span-2 lg:col-span-4 xl:col-span-4",
  5: "sm:col-span-2 lg:col-span-4 xl:col-span-5",
  6: "sm:col-span-2 lg:col-span-4 xl:col-span-6",
};

const rowMap: Record<number, string> = {
  1: "lg:row-span-1 xl:row-span-1",
  2: "lg:row-span-2 xl:row-span-2",
  3: "lg:row-span-2 xl:row-span-3",
};

export type FilledTone = "graphite" | "primary" | "critical";

const filledMap: Record<FilledTone, string> = {
  graphite: "bg-sidebar text-sidebar-foreground border-sidebar-border",
  primary: "bg-primary text-primary-foreground border-primary",
  critical: "bg-destructive text-destructive-foreground border-destructive",
};

export function Metric({
  label,
  value,
  hint,
  delta,
  tone = "neutral",
  className,
  index = 0,
  icon,
  span = 1,
  rows = 1,
  filled,
}: {
  label: string;
  value: string;
  hint?: string;
  delta?: string;
  tone?: "neutral" | "positive" | "caution" | "critical" | "accent";
  className?: string;
  index?: number;
  icon?: React.ReactNode;
  span?: 1 | 2 | 3 | 4 | 5 | 6;
  rows?: 1 | 2 | 3;
  filled?: FilledTone;
}) {
  const bar = {
    neutral: "bg-muted-foreground/30",
    positive: "bg-success",
    caution: "bg-warning",
    critical: "bg-destructive",
    accent: "bg-primary",
  }[tone];
  const glow = {
    neutral: "group-hover:shadow-[0_10px_30px_-18px_var(--muted-foreground)]",
    positive: "group-hover:shadow-[0_10px_30px_-18px_var(--success)]",
    caution: "group-hover:shadow-[0_10px_30px_-18px_var(--warning)]",
    critical: "group-hover:shadow-[0_10px_30px_-18px_var(--destructive)]",
    accent: "group-hover:shadow-[0_10px_30px_-18px_var(--primary)]",
  }[tone];
  return (
    <div
      style={{ animationDelay: `${index * 55}ms` }}
      className={cn(
        "group border-border bg-card animate-bento tile-hover relative flex min-h-36 flex-col justify-between overflow-hidden rounded-xl border p-4",
        "hover:-translate-y-0.5 hover:shadow-md",
        filled ? filledMap[filled] : "hover:border-primary/30",
        glow,
        spanMap[span],
        rowMap[rows],
        className,
      )}
    >
      <span
        className={cn(
          "absolute inset-x-0 top-0 h-0.5 origin-left scale-x-100 transition-transform duration-500",
          filled ? "bg-current/30" : bar,
        )}
        aria-hidden
      />
      <span
        data-motion-decor="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        aria-hidden
      >
        <span className="via-primary/10 absolute inset-y-0 -left-1/3 w-1/3 skew-x-12 bg-gradient-to-r from-transparent to-transparent [animation:sheen_1.1s_ease-out] group-hover:[animation:sheen_1.1s_ease-out]" />
      </span>
      <div className="relative flex items-start justify-between gap-2">
        <p
          className={cn(
            "text-[11px] font-medium tracking-[0.1em] uppercase",
            filled ? "opacity-75" : "text-muted-foreground",
          )}
        >
          {label}
        </p>
        {delta ? (
          <span
            className={cn(
              "rounded-sm border px-1.5 py-0.5 font-mono text-[10px] transition-colors",
              filled
                ? "border-current/30 opacity-80"
                : "text-muted-foreground border-border group-hover:border-primary/40 group-hover:text-primary",
            )}
          >
            {delta}
          </span>
        ) : icon ? (
          <span
            className={cn(
              "transition-colors",
              filled
                ? "opacity-80"
                : "text-muted-foreground group-hover:text-primary",
            )}
          >
            {icon}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          "relative mt-4 font-mono leading-none font-semibold tracking-tighter tabular-nums transition-transform duration-300 group-hover:translate-x-0.5",
          "min-w-0 break-words hyphens-auto",
          value.length > 9
            ? "text-2xl sm:text-3xl"
            : rows > 1 || span > 1
              ? "text-4xl sm:text-5xl"
              : "text-3xl sm:text-4xl",
        )}
      >
        {value}
      </p>
      {hint ? (
        <p
          className={cn(
            "relative mt-2 text-xs",
            filled ? "opacity-75" : "text-muted-foreground",
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function BentoGrid({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4 lg:auto-rows-[minmax(9rem,auto)] lg:grid-flow-row-dense xl:auto-rows-[minmax(8.5rem,auto)] xl:grid-cols-6 xl:gap-2.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function BentoCard({
  span = 2,
  rows = 1,
  filled,
  wide,
  title,
  description,
  actions,
  footer,
  children,
  className,
  bodyClassName,
  index = 0,
}: {
  span?: 1 | 2 | 3 | 4 | 5 | 6;
  rows?: 1 | 2 | 3;
  filled?: FilledTone;
  wide?: boolean;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  index?: number;
}) {
  return (
    <section
      style={{ animationDelay: `${index * 55}ms` }}
      className={cn(
        "group border-border bg-card animate-bento tile-hover flex min-h-36 flex-col overflow-hidden rounded-xl border",
        "hover:shadow-md",
        filled ? filledMap[filled] : "hover:border-primary/25",
        spanMap[span],
        rowMap[rows],
        wide && "sm:col-span-2",
        className,
      )}
    >
      {title ? (
        <header
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3",
            filled ? "border-current/20" : "border-border",
          )}
        >
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
            {description ? (
              <p
                className={cn(
                  "mt-0.5 text-xs",
                  filled ? "opacity-75" : "text-muted-foreground",
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {actions}
        </header>
      ) : null}
      <div className={cn("min-w-0 flex-1", bodyClassName)}>{children}</div>
      {footer ? (
        <div
          className={cn(
            "border-t px-4 py-2 text-[11px]",
            filled
              ? "border-current/20 opacity-75"
              : "border-border text-muted-foreground",
          )}
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}
