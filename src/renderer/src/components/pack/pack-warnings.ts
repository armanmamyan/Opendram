import type { Translate } from "@apollo/kit";
import type {
  Locale,
  PackResolved,
  PackWriteWarning,
} from "@apollo/engine/schema";
import { BUILTIN_FIELDS, customFieldLabel } from "./pack-catalog";

const SHOWN = 3;

const FORM_LABELS: Partial<Record<PackWriteWarning["entity"], string>> = {
  subject: "subjects.form",
  tx: "tx.form",
  wallet: "wallets.form",
};

function warningLabel(
  w: PackWriteWarning,
  pack: Pick<PackResolved, "customFields"> | null | undefined,
  locale: Locale,
  t: Translate,
): string {
  // The amount is there; what it calls for is the identity check.
  if (w.id.startsWith("occasionalTx:")) return t("pack.warnings.cdd");
  if (w.field.startsWith("extras.")) {
    const key = w.field.slice("extras.".length);
    const field = pack?.customFields.find(
      (f) => f.entity === w.entity && f.key === key,
    );
    return field ? customFieldLabel(field, locale) : key;
  }
  const builtin = BUILTIN_FIELDS.find(
    (f) => f.key === `${w.entity}.${w.field}`,
  );
  if (builtin) return t(builtin.labelKey);
  const key = `${FORM_LABELS[w.entity] ?? w.entity}.${w.field}`;
  const label = t(key);
  return label === key ? w.field : label;
}

/**
 * One line for the pack's soft checks on a record that was saved: how many,
 * and the first few by name. Null when there is nothing to say.
 */
export function packWarningText(
  warnings: readonly PackWriteWarning[] | undefined,
  pack: Pick<PackResolved, "customFields"> | null | undefined,
  locale: Locale,
  t: Translate,
): string | null {
  const labels = [
    ...new Set((warnings ?? []).map((w) => warningLabel(w, pack, locale, t))),
  ];
  if (labels.length === 0) return null;
  const rest = labels.length - SHOWN;
  const fields = labels.slice(0, SHOWN).join(", ");
  return t("pack.warnings", {
    count: labels.length,
    fields: rest > 0 ? `${fields} ${t("deal.list.more", { n: rest })}` : fields,
  });
}
