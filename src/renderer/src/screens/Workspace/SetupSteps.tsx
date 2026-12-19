import { useI18n } from "@apollo/kit";
import { Check } from "lucide-react";

/** Owner setup progress: team → connect → password → invite. */
export function SetupSteps({ step }: { step: number }) {
  const { t } = useI18n();
  return (
    <ol className="grid grid-cols-4 gap-2 text-xs">
      {(["team", "connect", "password", "invite"] as const).map(
        (key, index) => (
          <li
            key={key}
            aria-current={index === step ? "step" : undefined}
            className={`flex items-center gap-1.5 border-t-2 pt-2 ${index <= step ? "border-primary font-medium" : "border-border text-muted-foreground"}`}
          >
            <span className="bg-muted grid size-6 shrink-0 place-items-center rounded-full">
              {index < step ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                index + 1
              )}
            </span>
            {t(`workspace.step.${key}`)}
          </li>
        ),
      )}
    </ol>
  );
}
