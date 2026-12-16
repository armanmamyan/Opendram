import type { Locale } from "@apollo/engine/schema";
import { enumLabel } from "../../i18n";
import { SelectField, SelectOption } from "../controls";

export function EnumSelect<T extends string>({
  id,
  value,
  values,
  onChange,
  locale,
  allowEmpty,
  emptyLabel,
}: {
  id?: string;
  value: T | "";
  values: readonly T[];
  onChange: (v: T | "") => void;
  locale: Locale;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  return (
    <SelectField
      id={id}
      value={value}
      onValueChange={(value) => onChange(value as T | "")}
      className="border-input bg-background focus-visible:ring-ring h-8 w-full rounded-md border px-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1"
    >
      {allowEmpty ? (
        <SelectOption value="">{emptyLabel ?? "—"}</SelectOption>
      ) : null}
      {values.map((v) => (
        <SelectOption key={v} value={v}>
          {enumLabel(v, locale)}
        </SelectOption>
      ))}
    </SelectField>
  );
}
