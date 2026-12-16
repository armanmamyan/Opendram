import type { PackCustomField } from "@apollo/engine/schema";
import { useI18n } from "@apollo/kit";
import { Field, useLocale } from "../bits";
import { Checkbox, Input, SelectField, SelectOption } from "../controls";

function labelFor(field: PackCustomField, locale: string): string {
  return (
    field.label[locale as "hy" | "ru" | "en"] ??
    field.label.en ??
    field.label.hy ??
    field.label.ru ??
    field.key
  );
}

export function CustomFieldInput({
  field,
  value,
  onChange,
  id,
}: {
  field: PackCustomField;
  value: unknown;
  onChange: (value: unknown) => void;
  id: string;
}) {
  const locale = useLocale();
  const { t } = useI18n();
  const label = labelFor(field, locale);
  if (field.type === "boolean") {
    return (
      <label className="flex items-center gap-2 text-sm" htmlFor={id}>
        <Checkbox
          id={id}
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
        {label}
      </label>
    );
  }
  if (field.type === "enum") {
    return (
      <Field label={label} htmlFor={id}>
        <SelectField
          id={id}
          value={typeof value === "string" ? value : ""}
          onValueChange={onChange}
          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
        >
          <SelectOption value="">{t("tx.form.none")}</SelectOption>
          {(field.options ?? []).map((option) => (
            <SelectOption key={option} value={option}>
              {option}
            </SelectOption>
          ))}
        </SelectField>
      </Field>
    );
  }
  const text = typeof value === "string" ? value : "";
  return (
    <Field label={label} htmlFor={id}>
      <Input
        id={id}
        type={field.type === "date" ? "date" : "text"}
        inputMode={field.type === "decimal" ? "decimal" : undefined}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        className="h-8"
      />
    </Field>
  );
}
