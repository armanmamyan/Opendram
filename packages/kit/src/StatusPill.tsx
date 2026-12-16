import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const pill = cva(
  "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium tracking-tight whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-border bg-secondary text-secondary-foreground",
        positive: "border-success/30 bg-success/10 text-success",
        caution: "border-warning/35 bg-warning/12 text-warning-foreground",
        critical: "border-destructive/30 bg-destructive/10 text-destructive",
        info: "border-info/30 bg-info/10 text-info",
        accent: "border-primary/30 bg-primary/10 text-primary",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type Tone = NonNullable<VariantProps<typeof pill>["tone"]>;

// Dot + label: colour is never the sole indicator of state (spec §12/§14).
export function StatusPill({
  tone,
  children,
  className,
}: VariantProps<typeof pill> & {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn(pill({ tone }), className)}>
      <span
        className="size-1.5 rounded-full bg-current opacity-80"
        aria-hidden
      />
      {children}
    </span>
  );
}

export function toneForState(state: string): Tone {
  switch (state) {
    case "APPROVED":
    case "Resolved":
    case "Responded":
    case "Published":
    case "Active":
    case "Clear":
      return "positive";
    case "MANUAL_REVIEW":
    case "EDD_REQUIRED":
    case "Escalated":
    case "Clarification":
    case "Awaiting approval":
    case "Conditions applied":
      return "caution";
    case "RESTRICTED":
    case "REJECTED":
    case "Declined":
    case "Suspended":
      return "critical";
    case "CHECKS_PENDING":
    case "In review":
    case "Under review":
    case "Sent":
      return "info";
    default:
      return "neutral";
  }
}

export function riskTone(risk: string): Tone {
  return risk === "high"
    ? "critical"
    : risk === "medium"
      ? "caution"
      : "positive";
}
