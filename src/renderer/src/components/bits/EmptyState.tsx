import type { ReactNode } from "react";
import { Inbox, type LucideIcon } from "lucide-react";

export function EmptyState({
  icon: Icon = Inbox,
  title,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <Icon
        className="text-muted-foreground size-12"
        strokeWidth={1.25}
        aria-hidden
      />
      <p className="text-muted-foreground max-w-sm text-sm">{title}</p>
      {action}
    </div>
  );
}
