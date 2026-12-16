import { Waves, Wind } from "lucide-react";
import { cn } from "@/lib/utils";
import { useT } from "./i18n";
import { useMotionPreference } from "./motion";

/** Header control that softens dashboard motion for users who prefer less of it. */
export function MotionToggle({ className }: { className?: string }) {
  const { reduced, systemReduced, toggle } = useMotionPreference();
  const t = useT();

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={reduced}
      title={
        reduced
          ? systemReduced
            ? t("ui.motion.onTitleSystem")
            : t("ui.motion.onTitle")
          : t("ui.motion.offTitle")
      }
      className={cn(
        "border-border text-muted-foreground hover:bg-secondary hover:text-foreground inline-flex h-9 min-h-9 items-center gap-1.5 rounded-sm border px-2.5 text-xs transition-colors",
        reduced && "border-primary/40 bg-primary/10 text-primary",
        className,
      )}
    >
      {reduced ? <Waves className="size-3.5" /> : <Wind className="size-3.5" />}
      <span className="hidden sm:inline">
        {reduced ? t("ui.motion.reduced") : t("ui.motion.full")}
      </span>
    </button>
  );
}
