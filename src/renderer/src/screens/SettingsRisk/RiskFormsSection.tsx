import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { RiskFormListItem } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { SectionTitle, useLocale } from "../../components/bits";
import { loc } from "../../components/risk";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";
import { RiskFormEditor } from "./RiskFormEditor";

/** Settings → Risk forms: list, create, edit, archive. */
export function RiskFormsSection() {
  const { t } = useI18n();
  const locale = useLocale();
  const { data: forms, reload } = useOp(
    () => call("riskForm.list", { includeArchived: true }),
    [],
  );
  const [editing, setEditing] = useState<RiskFormListItem | null>(null);
  const [open, setOpen] = useState(false);

  return (
    <section id="risk-forms">
      <SectionTitle
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            <Plus aria-hidden /> {t("settings.risk.new")}
          </Button>
        }
      >
        {t("settings.risk.title")}
      </SectionTitle>
      <p className="text-muted-foreground mb-3 text-xs">
        {t("settings.risk.hint")}
      </p>
      <ul className="border-border bg-card divide-border divide-y rounded-md border">
        {(forms ?? []).map((f) => (
          <li
            key={f.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {loc(f.name, locale, f.id)}
                {!f.active ? (
                  <span className="text-muted-foreground ml-2 text-xs font-normal">
                    {t("settings.risk.archived")}
                  </span>
                ) : null}
              </p>
              <p className="text-muted-foreground text-xs">
                {t(`settings.risk.target.${f.appliesTo}`)} ·{" "}
                {t("settings.risk.questions", { count: f.questions.length })} ·{" "}
                {f.builtIn
                  ? t("settings.risk.builtIn")
                  : t("risk.version", { version: f.version })}{" "}
                ·{" "}
                {t("risk.thresholdsHint", {
                  medium: f.thresholds.medium,
                  high: f.thresholds.high,
                  prohibited:
                    f.thresholds.prohibited === null
                      ? ""
                      : t("risk.prohibitedFrom", {
                          value: f.thresholds.prohibited,
                        }),
                })}
              </p>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(f);
                setOpen(true);
              }}
            >
              {t("settings.risk.edit")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void call("riskForm.setActive", {
                  id: f.id,
                  active: !f.active,
                }).then(reload)
              }
            >
              {f.active
                ? t("settings.risk.archive")
                : t("settings.risk.restore")}
            </Button>
          </li>
        ))}
      </ul>
      <RiskFormEditor
        open={open}
        onOpenChange={setOpen}
        existing={editing}
        onSaved={reload}
      />
    </section>
  );
}
