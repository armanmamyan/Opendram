import type { ReactNode } from "react";
import { cn } from "@apollo/ui";
import { Label } from "@/components/ui/label";
import { fieldDomId } from "./deal-form";

/**
 * Field of the deal form. The input inside uses fieldA11y(path, error), so
 * its label, error text and focus target all derive from the same path.
 */
export function DealField({
  label,
  path,
  error,
  hint,
  children,
  className,
  alignLabel,
}: {
  label: string;
  path: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Reserve two label lines so inputs in one row line up. */
  alignLabel?: boolean;
}) {
  const id = fieldDomId(path);
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label
        id={`${id}-label`}
        htmlFor={id}
        className={cn(
          "text-xs font-medium",
          alignLabel && "flex min-h-[2lh] items-end leading-snug",
        )}
      >
        {label}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}
