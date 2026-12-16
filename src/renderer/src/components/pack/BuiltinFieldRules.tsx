import { useI18n } from "@apollo/kit";
import { Checkbox } from "../controls";
import { useApp } from "../../lib/store";
import { BUILTIN_FIELDS, LOCKED_FIELDS, type FieldRule } from "./pack-catalog";

export function BuiltinFieldRules({
  rules,
  onChange,
}: {
  rules: Record<string, FieldRule>;
  onChange: (next: Record<string, FieldRule>) => void;
}) {
  const { t } = useI18n();
  const { naming } = useApp();
  const groups = [
    {
      entity: "subject" as const,
      title: naming?.subjects ?? t("nav.subjects"),
    },
    {
      entity: "tx" as const,
      title: naming?.transactions ?? t("nav.transactions"),
    },
  ];

  function setRule(key: string, patch: Partial<FieldRule>) {
    const current = rules[key] ?? { visible: true, required: false };
    const next = { ...current, ...patch };
    if (next.required) next.visible = true;
    if (!next.visible) next.required = false;
    onChange({ ...rules, [key]: next });
  }

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <div key={group.entity}>
          <p className="mb-1 text-xs font-medium">{group.title}</p>
          <ul className="divide-border divide-y">
            {LOCKED_FIELDS.filter((field) => field.entity === group.entity).map(
              (field) => (
                <li
                  key={field.labelKey}
                  className="flex items-center gap-4 py-1.5 text-sm"
                >
                  <span className="flex-1">{t(field.labelKey)}</span>
                  <span className="text-muted-foreground text-xs">
                    {t("settings.pack.alwaysRequired")}
                  </span>
                </li>
              ),
            )}
            {BUILTIN_FIELDS.filter(
              (field) => field.entity === group.entity,
            ).map((field) => {
              const current = rules[field.key] ?? {
                visible: true,
                required: false,
              };
              return (
                <li
                  key={field.key}
                  className="flex items-center gap-4 py-1.5 text-sm"
                >
                  <span className="flex-1">{t(field.labelKey)}</span>
                  <label className="flex items-center gap-1 text-xs">
                    <Checkbox
                      checked={current.visible}
                      onCheckedChange={(value) =>
                        setRule(field.key, { visible: value === true })
                      }
                    />
                    {t("settings.jurisdiction.show")}
                  </label>
                  <label className="flex items-center gap-1 text-xs">
                    <Checkbox
                      checked={current.required}
                      onCheckedChange={(value) =>
                        setRule(field.key, { required: value === true })
                      }
                    />
                    {t("settings.jurisdiction.required")}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
