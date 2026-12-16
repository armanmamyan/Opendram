import type { Locale, Localized, RiskForm } from "@apollo/engine/schema";

/** A localized label in the UI language, falling back through hy → ru → en. */
export function loc(
  l: Localized | undefined,
  locale: Locale,
  fallback = "",
): string {
  if (!l) return fallback;
  return (
    l[locale]?.trim() ||
    l.en?.trim() ||
    l.hy?.trim() ||
    l.ru?.trim() ||
    fallback
  );
}

/** Highest score a form can produce (for the builder's thresholds hint). */
export function maxScore(form: Pick<RiskForm, "questions">): number {
  let total = 0;
  for (const q of form.questions) {
    if (q.type === "multi")
      total += q.options.reduce((s, o) => s + Math.max(0, o.weight), 0);
    else if (q.type === "choice" || q.type === "boolean")
      total += Math.max(0, ...q.options.map((o) => o.weight));
    else if (q.type === "number")
      total += Math.max(0, ...q.bands.map((b) => b.weight));
  }
  return total;
}

export function slugify(text: string, fallback: string): string {
  const s = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return s || fallback;
}
