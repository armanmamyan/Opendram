import type { ReactNode } from "react";

export function SectionTitle({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
        {children}
      </h3>
      {actions}
    </div>
  );
}
