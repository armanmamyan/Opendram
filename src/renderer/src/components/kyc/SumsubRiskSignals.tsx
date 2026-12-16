import { useI18n } from "@apollo/kit";
import type { Applicant } from "@apollo/engine/schema";
import { Pill, SectionTitle, useLocale } from "../bits";
import { enumLabel } from "../../i18n";

/** What Sumsub said about risk on the last Fetch: AML, score, labels, comment. */
export function SumsubRiskSignals({ applicant }: { applicant: Applicant }) {
  const { t } = useI18n();
  const locale = useLocale();
  const signals = applicant.riskSignals ?? [];
  return (
    <section className="border-border bg-muted/30 space-y-2 rounded-md border px-3 py-2.5">
      <SectionTitle>{t("kyc.risk.title")}</SectionTitle>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="text-muted-foreground">{t("kyc.panel.aml")}</span>
          <Pill kind="screening" value={applicant.amlStatus} />
        </span>
        {applicant.riskScore !== null && applicant.riskScore !== undefined ? (
          <span className="flex items-center gap-1.5">
            <span className="text-muted-foreground">{t("kyc.risk.score")}</span>
            <span className="num font-medium">{applicant.riskScore}</span>
          </span>
        ) : null}
      </div>
      {signals.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5" aria-label={t("kyc.risk.title")}>
          {signals.map((s, i) => (
            <li
              key={`${s.source}-${s.code}-${i}`}
              className="border-border bg-background mono rounded border px-1.5 py-0.5 text-[11px]"
              data-tone={s.category === "aml" ? "critical" : undefined}
              title={`${enumLabel(s.source, locale)} · ${enumLabel(s.category, locale)}`}
            >
              {s.category !== "tag" && s.category !== "review"
                ? `${enumLabel(s.category, locale)}: `
                : ""}
              {s.code}
            </li>
          ))}
        </ul>
      ) : applicant.lastFetchedAt ? (
        <p className="text-muted-foreground text-xs">{t("kyc.risk.none")}</p>
      ) : null}
      {applicant.reviewComment ? (
        <p className="text-xs">
          <span className="text-muted-foreground">
            {t("kyc.risk.comment")}:{" "}
          </span>
          <span className="selectable">{applicant.reviewComment}</span>
        </p>
      ) : null}
      <details className="text-xs">
        <summary className="text-muted-foreground cursor-pointer">
          {t("kyc.risk.how")}
        </summary>
        <p className="text-muted-foreground mt-1 leading-relaxed">
          {t("kyc.risk.howBody")}
        </p>
      </details>
    </section>
  );
}
