import { useI18n } from "@apollo/kit";
import type { RiskAnswer, RiskQuestion } from "@apollo/engine/schema";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox, Input } from "../controls";
import { Field, useLocale } from "../bits";
import { loc } from "./risk-text";

/** One question of a risk form, rendered for filling in. */
export function RiskQuestionInput({
  question,
  value,
  onChange,
  error,
}: {
  question: RiskQuestion;
  value: RiskAnswer | undefined;
  onChange: (value: RiskAnswer) => void;
  error?: string | null;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const id = `rq-${question.id}`;
  const label = `${loc(question.label, locale, question.id)}${question.required ? " *" : ""}`;
  const hint = loc(question.help, locale) || undefined;

  if (question.type === "boolean" || question.type === "choice") {
    const options =
      question.type === "boolean"
        ? question.options.map((o) => ({
            ...o,
            text:
              o.value === "yes" ? t("risk.answer.yes") : t("risk.answer.no"),
          }))
        : question.options.map((o) => ({
            ...o,
            text: loc(o.label, locale, o.value),
          }));
    return (
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium">{label}</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup">
          {options.map((o) => (
            <label
              key={o.value}
              className="border-input hover:bg-accent/50 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-ring flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-sm transition-colors has-[:focus-visible]:ring-1"
            >
              <input
                type="radio"
                name={id}
                value={o.value}
                checked={value === o.value}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              {o.text}
            </label>
          ))}
        </div>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="text-muted-foreground text-xs">{hint}</p>
        ) : null}
      </fieldset>
    );
  }
  if (question.type === "multi") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium">{label}</legend>
        <div className="flex flex-col gap-1.5">
          {question.options.map((o) => (
            <label key={o.value} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={picked.includes(o.value)}
                onCheckedChange={(on) =>
                  onChange(
                    on === true
                      ? [...picked, o.value]
                      : picked.filter((v) => v !== o.value),
                  )
                }
              />
              {loc(o.label, locale, o.value)}
            </label>
          ))}
        </div>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </fieldset>
    );
  }
  if (question.type === "number")
    return (
      <Field label={label} htmlFor={id} hint={hint} error={error}>
        <Input
          id={id}
          inputMode="decimal"
          value={typeof value === "number" ? String(value) : ""}
          onChange={(e) => {
            const raw = e.target.value.replace(/[\s,]/g, "");
            const n = Number(raw);
            onChange(raw === "" || !Number.isFinite(n) ? null : n);
          }}
          className="num h-8 max-w-56"
          required={question.required}
        />
      </Field>
    );
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <Textarea
        id={id}
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        rows={2}
        required={question.required}
      />
    </Field>
  );
}
