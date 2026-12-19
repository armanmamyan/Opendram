import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { Locale } from "@apollo/engine/schema";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectField, SelectOption } from "../../../components/controls";
import { failureOf, useLocale } from "../../../components/bits";
import { exportSavedToast } from "../../../components/exports";
import { call, failureMessage } from "../../../lib/casp";

const LANGUAGES: Locale[] = ["hy", "en", "ru"];

/**
 * Export the customer instruction (PDF) of a posted deal. Armenian by default,
 * independent of the interface language. Re-exporting never books anything.
 */
export function InstructionExport({
  txId,
  failedOnArrival,
}: {
  txId: string;
  /** Create and export posted the row but the export failed. */
  failedOnArrival: boolean;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [language, setLanguage] = useState<Locale>("hy");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    failedOnArrival ? t("deal.export.failedAfterPost") : null,
  );
  async function run() {
    setBusy(true);
    try {
      const r = await call("export.instructionPdf", { txId, language });
      setError(null);
      exportSavedToast(t, r.path);
    } catch (err) {
      const f = failureOf(err);
      setError(
        `${t("deal.export.failed")}: ${f ? failureMessage(f, locale) : String(err)}`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <label
            id="deal-export-language-label"
            htmlFor="deal-export-language"
            className="text-muted-foreground block text-xs"
          >
            {t("deal.export.language")}
          </label>
          <SelectField
            id="deal-export-language"
            aria-labelledby="deal-export-language-label"
            value={language}
            onValueChange={(v) => setLanguage(v as Locale)}
            className="border-input bg-background h-8 rounded-md border px-2 text-sm"
          >
            {LANGUAGES.map((l) => (
              <SelectOption key={l} value={l}>
                {t(`deal.lang.${l}`)}
              </SelectOption>
            ))}
          </SelectField>
        </div>
        <Button
          type="button"
          size="sm"
          variant={error ? "default" : "outline"}
          disabled={busy}
          onClick={() => void run()}
        >
          <FileDown aria-hidden />
          {error ? t("deal.export.retry") : t("deal.export")}
        </Button>
      </div>
      {error ? (
        <p
          role="alert"
          className="border-warning/40 bg-warning/10 rounded-md border px-3 py-2 text-xs"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
