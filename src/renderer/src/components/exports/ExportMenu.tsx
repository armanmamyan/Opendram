import { useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@apollo/kit";
import type { ExportScope } from "@apollo/engine";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  FileType2,
  Files,
} from "lucide-react";
import { call, failureMessage } from "../../lib/casp";
import { failureOf, useLocale } from "../bits";
import { exportSavedToast } from "./export-toast";

/** Header menu: export this user or transaction as XLSX / PDF / Markdown. */
export function ExportMenu({
  scope,
  onDossier,
}: {
  scope: ExportScope;
  /** Shown for users: opens the PDF dossier builder. */
  onDossier?: () => void;
}) {
  const { t } = useI18n();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);

  async function run(kind: "xlsx" | "pdf" | "md") {
    setBusy(true);
    try {
      const payload = { scope: { includeSeed: true, ...scope } };
      const r =
        kind === "xlsx"
          ? await call("export.xlsx", payload)
          : kind === "pdf"
            ? await call("export.pdf", payload)
            : await call("export.md", payload);
      exportSavedToast(t, r.path);
    } catch (err) {
      const f = failureOf(err);
      toast.error(t("export.failed"), {
        description: f ? failureMessage(f, locale) : String(err),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={busy}>
          <Download aria-hidden /> {t("export.menu")}
          <ChevronDown aria-hidden className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem onSelect={() => void run("xlsx")}>
          <FileSpreadsheet aria-hidden /> {t("export.xlsx")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("pdf")}>
          <FileType2 aria-hidden /> {t("export.pdf")}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void run("md")}>
          <FileText aria-hidden /> {t("export.md")}
        </DropdownMenuItem>
        {onDossier ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onDossier}>
              <Files aria-hidden /> {t("export.dossier")}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
