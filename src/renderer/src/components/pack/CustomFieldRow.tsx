import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "../bits";
import { Input, SelectField, SelectOption } from "../controls";
import {
  entityFromValue,
  keyFromLabel,
  type CustomFieldDraft,
} from "./pack-catalog";

const TYPES = ["string", "decimal", "date", "boolean", "enum"] as const;

export function CustomFieldRow({
  draft,
  subjectLabel,
  transactionLabel,
  walletLabel,
  onChange,
  onRemove,
}: {
  draft: CustomFieldDraft;
  subjectLabel: string;
  transactionLabel: string;
  walletLabel: string;
  onChange: (next: CustomFieldDraft) => void;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="border-border space-y-3 rounded-md border p-3">
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t("settings.pack.labelHy")} htmlFor={`${draft.id}-hy`}>
          <Input
            id={`${draft.id}-hy`}
            value={draft.labelHy}
            onChange={(e) => onChange({ ...draft, labelHy: e.target.value })}
            className="h-8"
          />
        </Field>
        <Field label={t("settings.pack.labelRu")} htmlFor={`${draft.id}-ru`}>
          <Input
            id={`${draft.id}-ru`}
            value={draft.labelRu}
            onChange={(e) => onChange({ ...draft, labelRu: e.target.value })}
            className="h-8"
          />
        </Field>
        <Field label={t("settings.pack.labelEn")} htmlFor={`${draft.id}-en`}>
          <Input
            id={`${draft.id}-en`}
            value={draft.labelEn}
            onChange={(e) => {
              const labelEn = e.target.value;
              onChange({
                ...draft,
                labelEn,
                key: draft.keyTouched
                  ? draft.key
                  : keyFromLabel(labelEn) || draft.key,
              });
            }}
            className="h-8"
          />
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field
          label={t("settings.pack.appliesTo")}
          htmlFor={`${draft.id}-entity`}
        >
          <SelectField
            id={`${draft.id}-entity`}
            value={draft.entity}
            onValueChange={(value) =>
              onChange({ ...draft, entity: entityFromValue(value) })
            }
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="subject">{subjectLabel}</SelectOption>
            <SelectOption value="tx">{transactionLabel}</SelectOption>
            <SelectOption value="wallet">{walletLabel}</SelectOption>
          </SelectField>
        </Field>
        <Field label={t("settings.pack.type")} htmlFor={`${draft.id}-type`}>
          <SelectField
            id={`${draft.id}-type`}
            value={draft.type}
            onValueChange={(value) =>
              onChange({
                ...draft,
                type: TYPES.find((type) => type === value) ?? "string",
              })
            }
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            {TYPES.map((type) => (
              <SelectOption key={type} value={type}>
                {t(`settings.pack.type.${type}`)}
              </SelectOption>
            ))}
          </SelectField>
        </Field>
      </div>
      {draft.type === "enum" ? (
        <Field
          label={t("settings.pack.options")}
          htmlFor={`${draft.id}-options`}
          hint={t("settings.pack.optionsHint")}
        >
          <Textarea
            id={`${draft.id}-options`}
            value={draft.options}
            rows={3}
            onChange={(e) => onChange({ ...draft, options: e.target.value })}
          />
        </Field>
      ) : null}
      <details>
        <summary className="text-muted-foreground cursor-pointer text-xs">
          {t("settings.pack.advanced")}
        </summary>
        <div className="mt-2">
          <Field
            label={t("settings.pack.key")}
            htmlFor={`${draft.id}-key`}
            hint={t("settings.pack.keyHint")}
          >
            <Input
              id={`${draft.id}-key`}
              value={draft.key}
              onChange={(e) =>
                onChange({ ...draft, key: e.target.value, keyTouched: true })
              }
              className="mono h-8"
              spellCheck={false}
            />
          </Field>
        </div>
      </details>
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="ghost" onClick={onRemove}>
          {t("settings.pack.remove")}
        </Button>
      </div>
    </div>
  );
}
