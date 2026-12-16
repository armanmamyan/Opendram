import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@apollo/kit";
import { RISK_FORM_TARGETS, type RiskFormTarget } from "@apollo/engine/schema";
import type { RiskFormListItem } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import {
  RecordDialog,
  RecordDialogCancel,
  RecordDialogContent,
} from "../../components/RecordDialog";
import { Input, SelectField, SelectOption } from "../../components/controls";
import {
  ErrorBanner,
  Field,
  failureOf,
  useLocale,
} from "../../components/bits";
import { loc, maxScore, slugify } from "../../components/risk";
import { call } from "../../lib/casp";
import { RiskQuestionEditor } from "./RiskQuestionEditor";
import {
  blankForm,
  blankQuestion,
  withText,
  type RiskFormDraft,
} from "./risk-form-draft";

/** Create or edit a scored risk form. Saving writes a new version. */
export function RiskFormEditor({
  open,
  onOpenChange,
  existing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: RiskFormListItem | null;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [draft, setDraft] = useState<RiskFormDraft>(() => blankForm(locale));
  const [dirty, setDirty] = useState(false);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [busy, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setDirty(false);
    setFailure(null);
    if (existing) {
      const {
        builtIn: _b,
        version: _v,
        updatedAt: _u,
        updatedBy: _by,
        ...rest
      } = existing;
      setDraft(structuredClone(rest));
    } else setDraft(blankForm(locale));
  }, [open, existing, locale]);

  const update = (next: Partial<RiskFormDraft>) => {
    setDirty(true);
    setDraft((d) => ({ ...d, ...next }));
  };
  const questions = draft.questions;
  const nameText = draft.name[locale] ?? "";

  return (
    <RecordDialog
      open={open}
      onOpenChange={onOpenChange}
      dirty={dirty}
      busy={busy}
    >
      <RecordDialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {existing
              ? loc(existing.name, locale, existing.id)
              : t("settings.risk.new")}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              setFailure(null);
              try {
                await call("riskForm.save", { form: draft });
                onOpenChange(false);
                onSaved();
              } catch (err) {
                setFailure(failureOf(err));
              }
            });
          }}
        >
          <ErrorBanner failure={failure} />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("settings.risk.name")}
              htmlFor="rf-name"
              className="col-span-2"
            >
              <Input
                id="rf-name"
                value={nameText}
                placeholder={loc(draft.name, locale)}
                onChange={(e) => {
                  const name = withText(draft.name, locale, e.target.value);
                  update(
                    existing
                      ? { name }
                      : { name, id: slugify(e.target.value, "risk-form") },
                  );
                }}
                className="h-8"
                required={!loc(draft.name, locale)}
                autoFocus
              />
            </Field>
            <Field
              label={t("settings.risk.description")}
              htmlFor="rf-desc"
              className="col-span-2"
            >
              <Textarea
                id="rf-desc"
                value={draft.description?.[locale] ?? ""}
                onChange={(e) =>
                  update({
                    description: withText(
                      draft.description,
                      locale,
                      e.target.value,
                    ),
                  })
                }
                rows={2}
              />
            </Field>
            <Field
              label={t("settings.risk.formId")}
              htmlFor="rf-id"
              hint={existing ? undefined : t("settings.risk.formIdHint")}
            >
              <Input
                id="rf-id"
                value={draft.id}
                onChange={(e) => update({ id: e.target.value.toLowerCase() })}
                className="mono h-8"
                disabled={Boolean(existing)}
                pattern="[a-z0-9][a-z0-9\-_]*"
                required
              />
            </Field>
            <Field label={t("settings.risk.appliesTo")} htmlFor="rf-target">
              <SelectField
                id="rf-target"
                value={draft.appliesTo}
                onValueChange={(v) =>
                  update({ appliesTo: v as RiskFormTarget })
                }
                className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
              >
                {RISK_FORM_TARGETS.map((target) => (
                  <SelectOption key={target} value={target}>
                    {t(`settings.risk.target.${target}`)}
                  </SelectOption>
                ))}
              </SelectField>
            </Field>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium">
              {t("settings.risk.thresholds")}
            </legend>
            <div className="grid grid-cols-3 gap-3">
              {(["medium", "high", "prohibited"] as const).map((k) => (
                <Field
                  key={k}
                  label={t(`settings.risk.${k}`)}
                  htmlFor={`rf-th-${k}`}
                  hint={
                    k === "prohibited"
                      ? t("settings.risk.prohibitedHint")
                      : undefined
                  }
                >
                  <Input
                    id={`rf-th-${k}`}
                    inputMode="decimal"
                    value={
                      draft.thresholds[k] === null
                        ? ""
                        : String(draft.thresholds[k])
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const n = Number(raw);
                      update({
                        thresholds: {
                          ...draft.thresholds,
                          [k]:
                            k === "prohibited" && raw === ""
                              ? null
                              : Number.isFinite(n)
                                ? n
                                : 0,
                        },
                      });
                    }}
                    className="num h-8"
                    required={k !== "prohibited"}
                  />
                </Field>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              {t("settings.risk.maxScore", { score: maxScore(draft) })}
            </p>
          </fieldset>

          <div className="max-h-[46vh] space-y-3 overflow-y-auto pr-1">
            {questions.map((q, i) => (
              <RiskQuestionEditor
                key={i}
                question={q}
                index={i}
                count={questions.length}
                onChange={(next) =>
                  update({
                    questions: questions.map((x, j) => (j === i ? next : x)),
                  })
                }
                onMove={(delta) => {
                  const next = [...questions];
                  const [moved] = next.splice(i, 1);
                  next.splice(i + delta, 0, moved!);
                  update({ questions: next });
                }}
                onRemove={() =>
                  update({ questions: questions.filter((_, j) => j !== i) })
                }
              />
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                const taken = new Set(questions.map((q) => q.id));
                let n = questions.length + 1;
                while (taken.has(`q${n}`)) n += 1;
                update({
                  questions: [...questions, blankQuestion("boolean", n)],
                });
              }}
            >
              <Plus aria-hidden /> {t("settings.risk.addQuestion")}
            </Button>
          </div>
          <DialogFooter>
            <RecordDialogCancel />
            <Button type="submit" disabled={busy}>
              {busy ? t("common.loading") : t("settings.risk.save")}
            </Button>
          </DialogFooter>
        </form>
      </RecordDialogContent>
    </RecordDialog>
  );
}
