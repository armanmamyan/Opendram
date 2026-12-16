import type {
  Locale,
  Localized,
  RiskForm,
  RiskQuestion,
  RiskQuestionType,
} from "@apollo/engine/schema";

/** What the builder edits: a form without engine-owned version fields. */
export type RiskFormDraft = Omit<
  RiskForm,
  "version" | "updatedAt" | "updatedBy"
>;

/** Set the label for the UI language, keeping the other translations. */
export function withText(
  l: Localized | undefined,
  locale: Locale,
  text: string,
): Localized {
  return { ...(l ?? {}), [locale]: text };
}

export function blankQuestion(type: RiskQuestionType, n: number): RiskQuestion {
  const id = `q${n}`;
  const yesNo = [
    { value: "yes", label: { en: "Yes", hy: "Այո", ru: "Да" }, weight: 10 },
    { value: "no", label: { en: "No", hy: "Ոչ", ru: "Нет" }, weight: 0 },
  ];
  return {
    id,
    type,
    label: {},
    required: type !== "text",
    options:
      type === "boolean"
        ? yesNo
        : type === "choice" || type === "multi"
          ? [
              { value: "a", label: {}, weight: 0 },
              { value: "b", label: {}, weight: 10 },
            ]
          : [],
    bands:
      type === "number"
        ? [
            { min: null, max: 1000, weight: 0 },
            { min: 1000, max: null, weight: 10 },
          ]
        : [],
  };
}

/** A switch of answer type keeps the label and resets what no longer fits. */
export function retype(
  q: RiskQuestion,
  type: RiskQuestionType,
  n: number,
): RiskQuestion {
  const fresh = blankQuestion(type, n);
  return {
    ...fresh,
    id: q.id,
    label: q.label,
    help: q.help,
    required: q.required,
  };
}

export function blankForm(locale: Locale): RiskFormDraft {
  return {
    id: "",
    name: { [locale]: "" },
    appliesTo: "subject",
    active: true,
    thresholds: { medium: 20, high: 40, prohibited: null },
    questions: [{ ...blankQuestion("boolean", 1), label: {} }],
  };
}
