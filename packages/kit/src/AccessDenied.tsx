import { ShieldAlert } from "lucide-react";
import { useT } from "./i18n";

/** Shown in place of a surface the active role is not permitted to view. */
export function AccessDenied({
  roleLabel,
  description,
}: {
  roleLabel: string;
  description?: string;
}) {
  const t = useT();
  return (
    <div className="border-border bg-card flex flex-col items-center gap-3 rounded-xl border px-6 py-16 text-center">
      <span className="bg-muted text-muted-foreground rounded-full p-3">
        <ShieldAlert className="size-5" />
      </span>
      <h2 className="text-base font-semibold">{t("ui.access.deniedTitle")}</h2>
      <p className="text-muted-foreground max-w-md text-sm">
        {description ?? t("ui.access.deniedDescription")}
      </p>
      <p className="text-muted-foreground font-mono text-[11px]">
        {t("ui.access.currentRole")}: {roleLabel}
      </p>
    </div>
  );
}
