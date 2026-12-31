import { cn } from "@apollo/ui";
import { Check } from "lucide-react";

/** Numbered steps; finished ones carry a check. */
export function StepRail({
  steps,
  current,
}: {
  steps: string[];
  current: number;
}) {
  return (
    <ol className="flex items-center gap-3">
      {steps.map((step, i) => (
        <li
          key={step}
          className="flex items-center gap-2 text-sm"
          aria-current={i === current ? "step" : undefined}
        >
          {i > 0 ? <span className="bg-border h-px w-6" aria-hidden /> : null}
          <span
            className={cn(
              "flex size-5 items-center justify-center rounded-full border text-xs",
              i < current && "border-blue-500 bg-blue-500 text-white",
              i === current && "border-blue-500 text-blue-500",
            )}
          >
            {i < current ? <Check className="size-3" aria-hidden /> : i + 1}
          </span>
          <span className={i === current ? "" : "text-muted-foreground"}>
            {step}
          </span>
        </li>
      ))}
    </ol>
  );
}
