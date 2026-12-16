import { useI18n } from "@apollo/kit";
import { RISK_QUESTION_TYPES, type RiskQuestion } from "@apollo/engine/schema";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../../components/controls";
import { Field, useLocale } from "../../components/bits";
import { loc, slugify } from "../../components/risk";
import { retype, withText } from "./risk-form-draft";

const num = (v: string): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const numOrNull = (v: string): number | null =>
  v.trim() === "" ? null : num(v);

/** Builder card for one question: label, type, options or ranges with weights. */
export function RiskQuestionEditor({
  question,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}: {
  question: RiskQuestion;
  index: number;
  count: number;
  onChange: (q: RiskQuestion) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const q = question;
  const id = `rqe-${index}`;
  const choices = q.type === "choice" || q.type === "multi";
  return (
    <fieldset className="border-border bg-card space-y-3 rounded-md border p-3">
      <legend className="sr-only">
        {t("settings.risk.question")} {index + 1}
      </legend>
      <div className="flex items-start gap-2">
        <span className="bg-muted text-muted-foreground num mt-6 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold">
          {index + 1}
        </span>
        <Field
          label={t("settings.risk.question")}
          htmlFor={`${id}-label`}
          className="flex-1"
        >
          <Input
            id={`${id}-label`}
            value={q.label[locale] ?? ""}
            placeholder={loc(q.label, locale)}
            onChange={(e) =>
              onChange({
                ...q,
                label: withText(q.label, locale, e.target.value),
              })
            }
            className="h-8"
            required={!loc(q.label, locale)}
          />
        </Field>
      </div>
      <div className="ml-7 flex flex-wrap items-end gap-x-4 gap-y-2">
        <Field
          label={t("settings.risk.questionType")}
          htmlFor={`${id}-type`}
          className="w-48"
        >
          <SelectField
            id={`${id}-type`}
            value={q.type}
            onValueChange={(v) =>
              onChange(retype(q, v as RiskQuestion["type"], index + 1))
            }
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            {RISK_QUESTION_TYPES.map((type) => (
              <SelectOption key={type} value={type}>
                {t(`settings.risk.type.${type}`)}
              </SelectOption>
            ))}
          </SelectField>
        </Field>
        <label className="flex h-8 items-center gap-2 text-xs">
          <Checkbox
            checked={q.required}
            onCheckedChange={(v) => onChange({ ...q, required: v === true })}
          />
          {t("settings.risk.required")}
        </label>
        <div className="ml-auto flex">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={index === 0}
            aria-label={t("settings.risk.moveUp")}
            title={t("settings.risk.moveUp")}
            onClick={() => onMove(-1)}
          >
            <ArrowUp aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={index === count - 1}
            aria-label={t("settings.risk.moveDown")}
            title={t("settings.risk.moveDown")}
            onClick={() => onMove(1)}
          >
            <ArrowDown aria-hidden />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            disabled={count === 1}
            aria-label={t("settings.risk.removeQuestion")}
            title={t("settings.risk.removeQuestion")}
            onClick={onRemove}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>

      {q.type === "boolean" ? (
        <div className="ml-7 grid max-w-sm grid-cols-2 gap-2">
          {q.options.map((o, i) => (
            <Field
              key={o.value}
              label={`${o.value === "yes" ? t("risk.answer.yes") : t("risk.answer.no")} · ${t("settings.risk.weight")}`}
              htmlFor={`${id}-w-${o.value}`}
            >
              <Input
                id={`${id}-w-${o.value}`}
                inputMode="decimal"
                value={String(o.weight)}
                onChange={(e) =>
                  onChange({
                    ...q,
                    options: q.options.map((x, j) =>
                      j === i ? { ...x, weight: num(e.target.value) } : x,
                    ),
                  })
                }
                className="num h-8"
              />
            </Field>
          ))}
        </div>
      ) : null}

      {choices ? (
        <div className="ml-7 space-y-2">
          {q.options.map((o, i) => (
            <div key={i} className="flex items-end gap-2">
              <Field
                label={t("settings.risk.option")}
                htmlFor={`${id}-o-${i}`}
                className="flex-1"
              >
                <Input
                  id={`${id}-o-${i}`}
                  value={o.label[locale] ?? ""}
                  placeholder={loc(o.label, locale, o.value)}
                  onChange={(e) => {
                    const label = withText(o.label, locale, e.target.value);
                    const taken = new Set(
                      q.options.filter((_, j) => j !== i).map((x) => x.value),
                    );
                    let value = slugify(e.target.value, o.value);
                    while (taken.has(value)) value = `${value}-${i}`;
                    onChange({
                      ...q,
                      options: q.options.map((x, j) =>
                        j === i ? { ...x, label, value } : x,
                      ),
                    });
                  }}
                  className="h-8"
                  required={!loc(o.label, locale)}
                />
              </Field>
              <Field
                label={t("settings.risk.weight")}
                htmlFor={`${id}-ow-${i}`}
                className="w-24"
              >
                <Input
                  id={`${id}-ow-${i}`}
                  inputMode="decimal"
                  value={String(o.weight)}
                  onChange={(e) =>
                    onChange({
                      ...q,
                      options: q.options.map((x, j) =>
                        j === i ? { ...x, weight: num(e.target.value) } : x,
                      ),
                    })
                  }
                  className="num h-8"
                />
              </Field>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={q.options.length <= 2}
                aria-label={t("common.remove")}
                onClick={() =>
                  onChange({
                    ...q,
                    options: q.options.filter((_, j) => j !== i),
                  })
                }
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              onChange({
                ...q,
                options: [
                  ...q.options,
                  {
                    value: `option-${q.options.length + 1}`,
                    label: {},
                    weight: 0,
                  },
                ],
              })
            }
          >
            <Plus aria-hidden /> {t("settings.risk.addOption")}
          </Button>
        </div>
      ) : null}

      {q.type === "number" ? (
        <div className="ml-7 space-y-2">
          {q.bands.map((b, i) => (
            <div key={i} className="flex items-end gap-2">
              <Field
                label={t("settings.risk.min")}
                htmlFor={`${id}-bmin-${i}`}
                className="w-32"
              >
                <Input
                  id={`${id}-bmin-${i}`}
                  inputMode="decimal"
                  value={b.min === null ? "" : String(b.min)}
                  placeholder="−∞"
                  onChange={(e) =>
                    onChange({
                      ...q,
                      bands: q.bands.map((x, j) =>
                        j === i ? { ...x, min: numOrNull(e.target.value) } : x,
                      ),
                    })
                  }
                  className="num h-8"
                />
              </Field>
              <Field
                label={t("settings.risk.max")}
                htmlFor={`${id}-bmax-${i}`}
                className="w-32"
              >
                <Input
                  id={`${id}-bmax-${i}`}
                  inputMode="decimal"
                  value={b.max === null ? "" : String(b.max)}
                  placeholder="∞"
                  onChange={(e) =>
                    onChange({
                      ...q,
                      bands: q.bands.map((x, j) =>
                        j === i ? { ...x, max: numOrNull(e.target.value) } : x,
                      ),
                    })
                  }
                  className="num h-8"
                />
              </Field>
              <Field
                label={t("settings.risk.weight")}
                htmlFor={`${id}-bw-${i}`}
                className="w-24"
              >
                <Input
                  id={`${id}-bw-${i}`}
                  inputMode="decimal"
                  value={String(b.weight)}
                  onChange={(e) =>
                    onChange({
                      ...q,
                      bands: q.bands.map((x, j) =>
                        j === i ? { ...x, weight: num(e.target.value) } : x,
                      ),
                    })
                  }
                  className="num h-8"
                />
              </Field>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={q.bands.length <= 1}
                aria-label={t("common.remove")}
                onClick={() =>
                  onChange({ ...q, bands: q.bands.filter((_, j) => j !== i) })
                }
              >
                <X aria-hidden />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() =>
              onChange({
                ...q,
                bands: [...q.bands, { min: null, max: null, weight: 0 }],
              })
            }
          >
            <Plus aria-hidden /> {t("settings.risk.addBand")}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}
