import { useI18n } from "@apollo/kit";
import { Cloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { WorkspaceSetupDraft } from "../../../../shared/workspace";

/** An unfinished owner setup, offered wherever a workspace can be started. */
export function SetupResumeCard({
  draft,
  disabled,
  onContinue,
  onDiscard,
}: {
  draft: WorkspaceSetupDraft;
  disabled?: boolean;
  onContinue: () => void;
  onDiscard: () => void;
}) {
  const { t } = useI18n();
  return (
    <section
      aria-label={t("setup.resume.title", { name: draft.name })}
      className="border-primary/40 bg-primary/5 flex flex-wrap items-center gap-3 rounded-xl border p-4"
    >
      <Cloud aria-hidden className="text-primary size-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium break-words">
          {t("setup.resume.title", { name: draft.name })}
        </p>
        <p className="text-muted-foreground text-xs leading-relaxed">
          {t(draft.link ? "setup.resume.activate" : "setup.resume.connect")}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={onDiscard}
        >
          {t("setup.resume.discard")}
        </Button>
        <Button size="sm" disabled={disabled} onClick={onContinue}>
          {t("setup.resume.continue")}
        </Button>
      </div>
    </section>
  );
}
