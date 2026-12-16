import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import type {
  RiskAnswer,
  RiskAssessment,
  RiskFormTarget,
} from "@apollo/engine/schema";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../RecordDialog";
import { SelectField, SelectOption } from "../controls";
import { ErrorBanner, Field, Pill, failureOf, useLocale } from "../bits";
import { call, failureMessage } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { loc } from "./risk-text";
import { RiskQuestionInput } from "./RiskQuestionInput";

/** Pick a risk form, answer it, watch the score, save the assessment. */
export function RiskAssessmentDialog({
  open,
  onOpenChange,
  targetKind,
  targetId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetKind: RiskFormTarget;
  targetId: string;
  onSaved: (a: RiskAssessment) => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const { data: forms } = useOp(
    () => call("riskForm.list", { appliesTo: targetKind }),
    [targetKind],
  );
  const [formId, setFormId] = useState("");
  const [answers, setAnswers] = useState<Record<string, RiskAnswer>>({});
  const [prefilled, setPrefilled] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, startTransition] = useTransition();
  const form = forms?.find((f) => f.id === formId) ?? null;

  useEffect(() => {
    if (open && forms?.length && !forms.some((f) => f.id === formId))
      setFormId(forms[0]!.id);
  }, [open, forms, formId]);

  useEffect(() => {
    if (!open || !formId) return;
    let cancelled = false;
    setDirty(false);
    setFailure(null);
    setNote("");
    void call("risk.prefill", { formId, targetKind, targetId }).then((p) => {
      if (cancelled) return;
      setAnswers(p);
      setPrefilled(Object.keys(p));
    });
    return () => {
      cancelled = true;
    };
  }, [open, formId, targetKind, targetId]);

  const { data: score } = useOp(
    async () => (formId ? call("risk.score", { formId, answers }) : null),
    [formId, answers],
  );

  const errFor = (qid: string) =>
    failure?.field === `answers.${qid}`
      ? failureMessage(failure, locale)
      : null;

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("risk.assess")}</DialogTitle>
        </DialogHeader>
        {forms && forms.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("risk.noForms")}</p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                setFailure(null);
                try {
                  const a = await call("risk.assess", {
                    formId,
                    targetKind,
                    targetId,
                    answers,
                    note,
                  });
                  onOpenChange(false);
                  onSaved(a);
                } catch (err) {
                  setFailure(failureOf(err));
                }
              });
            }}
          >
            {forms && forms.length > 1 ? (
              <Field label={t("risk.form")} htmlFor="ra-form">
                <SelectField
                  id="ra-form"
                  value={formId}
                  onValueChange={setFormId}
                  className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
                >
                  {forms.map((f) => (
                    <SelectOption key={f.id} value={f.id}>
                      {loc(f.name, locale, f.id)}
                    </SelectOption>
                  ))}
                </SelectField>
              </Field>
            ) : form ? (
              <p className="text-sm font-medium">
                {loc(form.name, locale, form.id)}
              </p>
            ) : null}
            {form?.description ? (
              <p className="text-muted-foreground -mt-2 text-xs">
                {loc(form.description, locale)}
              </p>
            ) : null}
            {prefilled.length > 0 ? (
              <p className="text-muted-foreground text-xs">
                {t("risk.prefilled")}
              </p>
            ) : null}
            <ErrorBanner
              failure={
                failure && !failure.field?.startsWith("answers.")
                  ? failure
                  : null
              }
            />
            <div className="max-h-[52vh] space-y-4 overflow-y-auto pr-1">
              {form?.questions.map((q) => (
                <RiskQuestionInput
                  key={q.id}
                  question={q}
                  value={answers[q.id]}
                  error={errFor(q.id)}
                  onChange={(v) => {
                    setDirty(true);
                    setAnswers((s) => ({ ...s, [q.id]: v }));
                  }}
                />
              ))}
              <Field label={t("risk.note")} htmlFor="ra-note">
                <Textarea
                  id="ra-note"
                  value={note}
                  onChange={(e) => {
                    setDirty(true);
                    setNote(e.target.value);
                  }}
                  rows={2}
                />
              </Field>
            </div>
            <DialogFooter className="items-center sm:justify-between">
              <div
                className="flex items-center gap-2 text-sm"
                aria-live="polite"
              >
                <span className="text-muted-foreground">{t("risk.score")}</span>
                <span className="num font-semibold">{score?.score ?? 0}</span>
                {score ? <Pill kind="risk" value={score.level} /> : null}
              </div>
              <div className="flex gap-2">
                <RecordDialogCancel />
                <Button type="submit" disabled={busy || !form}>
                  {busy ? t("common.loading") : t("risk.save")}
                </Button>
              </div>
            </DialogFooter>
          </form>
        )}
      </RecordDialogContent>
    </RecordDialog>
  );
}
