import type { PackCustomField } from "@apollo/engine/schema";
import { useI18n } from "@apollo/kit";
import { Field, useLocale } from "../bits";
import { Checkbox, Input, SelectField, SelectOption } from "../controls";
import { customFieldLabel, customFieldRequired } from "./pack-catalog";

export function CustomFieldInput({
  field,
  value,
  onChange,
  id,
  required = customFieldRequired(field),
  error,
}: {
  field: PackCustomField;
  value: unknown;
  onChange: (value: unknown) => void;
  id: string;
  /** Subject forms pass the answer for the current kind. */
  required?: boolean;
  error?: string | null;
}) {
  const locale = useLocale();
  const { t } = useI18n();
  const label = `${customFieldLabel(field, locale)}${required ? " *" : ""}`;
  if (field.type === "boolean") {
    return (
      <div className="space-y-1.5">
        <label className="flex items-center gap-2 text-sm" htmlFor={id}>
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={(checked) => onChange(checked === true)}
          />
          {label}
        </label>
        {error ? (
          <p className="text-destructive text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    );
  }
  if (field.type === "enum") {
    return (
      <Field label={label} htmlFor={id} error={error}>
        <SelectField
          id={id}
          value={typeof value === "string" ? value : ""}
          onValueChange={onChange}
          className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          aria-required={required || undefined}
          aria-invalid={Boolean(error)}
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
    <Field label={label} htmlFor={id} error={error}>
      <Input
        id={id}
        type={field.type === "date" ? "date" : "text"}
        inputMode={field.type === "decimal" ? "decimal" : undefined}
        value={text}
        onChange={(e) => onChange(e.target.value)}
        className="h-8"
        required={required}
        aria-invalid={Boolean(error)}
      />
    </Field>
  );
}
