import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { RiskFormTarget, RiskLevel } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { ClipboardCheck, Plus } from "lucide-react";
import {
  EmptyState,
  ErrorBanner,
  Pill,
  SectionTitle,
  failureOf,
  useLocale,
} from "../bits";
import { call, failureMessage } from "../../lib/casp";
import { useApp, useOp } from "../../lib/store";
import { fmtDateTime } from "../../lib/format";
import { RiskAssessmentDialog } from "./RiskAssessmentDialog";

/** Assessment history for a user or transaction, with Apply for users. */
export function RiskAssessments({
  targetKind,
  targetId,
  currentLevel,
  readOnly,
  onChanged,
}: {
  targetKind: RiskFormTarget;
  targetId: string;
  /** The user's risk level today; enables Apply when it differs. */
  currentLevel?: RiskLevel;
  readOnly: boolean;
  /** Called after a level is applied, so the page can refresh the user. */
  onChanged?: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { settings } = useApp();
  const { data, reload } = useOp(
    () => call("risk.assessments.list", { targetKind, targetId }),
    [targetKind, targetId],
  );
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const role = settings?.deskRole ?? "owner";
  const canApply =
    targetKind === "subject" &&
    !readOnly &&
    (role === "owner" || role === "compliance");

  return (
    <section className="space-y-2">
      <SectionTitle
        actions={
          readOnly ? null : (
            <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
              <Plus aria-hidden /> {t("risk.new")}
            </Button>
          )
        }
      >
        {t("risk.title")}
      </SectionTitle>
      <p className="text-muted-foreground text-xs">{t("risk.hint")}</p>
      <ErrorBanner message={error} />
      {data && data.length === 0 ? (
        <div className="border-border bg-card rounded-md border">
          <EmptyState icon={ClipboardCheck} title={t("risk.empty")} />
        </div>
      ) : (
        <ul className="space-y-2">
          {(data ?? []).map((a) => (
            <li
              key={a.id}
              className="border-border bg-card rounded-md border p-3"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <Pill kind="risk" value={a.level} />
                <span className="text-sm font-medium">{a.formName}</span>
                <span className="text-muted-foreground text-xs">
                  {t("risk.version", { version: a.formVersion })}
                </span>
                <span className="num text-sm">
                  {t("risk.score")} {a.score}
                </span>
                <span className="text-muted-foreground ml-auto text-xs">
                  {fmtDateTime(a.at, locale)} · {a.actor}
                </span>
              </div>
              {a.note ? (
                <p className="selectable mt-1.5 text-sm">{a.note}</p>
              ) : null}
              <details className="mt-1.5 text-xs">
                <summary className="text-muted-foreground cursor-pointer">
                  {t("risk.breakdown")}
                </summary>
                <ul className="mt-1 space-y-0.5">
                  {a.breakdown.map((b) => (
                    <li
                      key={b.questionId}
                      className="flex justify-between gap-4"
                    >
                      <span className="text-muted-foreground">{b.label}</span>
                      <span className="num">
                        {b.weight > 0 ? `+${b.weight}` : b.weight}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
              {a.appliedAt ? (
                <p className="text-muted-foreground mt-1.5 text-xs">
                  {t("risk.applied", {
                    when: fmtDateTime(a.appliedAt, locale),
                  })}
                </p>
              ) : canApply && currentLevel && currentLevel !== a.level ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={applying !== null}
                  onClick={async () => {
                    setApplying(a.id);
                    setError(null);
                    try {
                      await call("risk.apply", { assessmentId: a.id });
                      reload();
                      onChanged?.();
                    } catch (err) {
                      const f = failureOf(err);
                      setError(f ? failureMessage(f, locale) : String(err));
                    } finally {
                      setApplying(null);
                    }
                  }}
                >
                  {t("risk.apply")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {!readOnly ? (
        <RiskAssessmentDialog
          open={open}
          onOpenChange={setOpen}
          targetKind={targetKind}
          targetId={targetId}
          onSaved={() => reload()}
        />
      ) : null}
    </section>
  );
}
