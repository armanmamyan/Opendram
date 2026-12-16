import { useI18n } from "@apollo/kit";
import { SectionTitle } from "./SectionTitle";

export function OtherFields({ entries }: { entries: [string, string][] }) {
  const { t } = useI18n();
  if (entries.length === 0) return null;
  return (
    <div className="mt-3">
      <SectionTitle>{t("subjects.otherFields")}</SectionTitle>
      <dl className="border-border bg-card grid grid-cols-[200px_1fr] gap-x-4 gap-y-1.5 rounded-md border p-4 text-sm">
        {entries.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="mono text-muted-foreground">{k}</dt>
            <dd className="selectable">{v || "—"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
