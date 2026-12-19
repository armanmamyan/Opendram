import { enumLabel } from "../../../i18n";
import { SelectField, SelectOption } from "../../../components/controls";
import { useLocale } from "../../../components/bits";
import type { fieldA11y } from "./deal-form";

/** Enum dropdown whose trigger carries the field's label, error and id. */
export function DealEnumSelect<T extends string>({
  a11y,
  value,
  values,
  onChange,
  emptyLabel,
}: {
  a11y: ReturnType<typeof fieldA11y>;
  value: T | "";
  values: readonly T[];
  onChange: (v: T | "") => void;
  /** Offers an empty choice with this label. */
  emptyLabel?: string;
}) {
  const locale = useLocale();
  return (
    <SelectField
      {...a11y}
      value={value}
      onValueChange={(v) => onChange(v as T | "")}
      className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
    >
      {emptyLabel !== undefined ? (
        <SelectOption value="">{emptyLabel}</SelectOption>
      ) : null}
      {values.map((v) => (
        <SelectOption key={v} value={v}>
          {enumLabel(v, locale)}
        </SelectOption>
      ))}
    </SelectField>
  );
}
