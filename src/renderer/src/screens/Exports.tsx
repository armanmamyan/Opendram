import {
  Checkbox,
  Input,
  SelectField,
  SelectOption,
} from "../components/controls";
import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { PageHeader } from "../components/PageHeader";
import type { ExportResult } from "@apollo/engine";
import type { EngineFailure } from "@apollo/engine/protocol";
import { Button } from "@/components/ui/button";
import {
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FileType2,
  Files,
} from "lucide-react";
import { DossierDialog } from "../components/exports";
import { call, isElectron } from "../lib/casp";
import { useApp, useOp } from "../lib/store";
import { ErrorBanner, Field, failureOf } from "../components/bits";

export function Exports() {
  const { t } = useI18n();
  const { vault } = useApp();
  const { data: subjects } = useOp(() => call("subject.list", {}), []);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [scope, setScope] = useState<"all" | "subject">("all");
  const [subjectId, setSubjectId] = useState("");
  const [includeSeed, setIncludeSeed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [failure, setFailure] = useState<EngineFailure | null>(null);
  const [dossier, setDossier] = useState(false);

  async function run(kind: "xlsx" | "pdf" | "md") {
    setBusy(kind);
    setFailure(null);
    setResult(null);
    try {
      const payload = {
        scope: {
          from: from ? `${from}T00:00:00` : undefined,
          to: to || undefined,
          subjectId: scope === "subject" && subjectId ? subjectId : undefined,
          includeSeed,
        },
      };
      const r =
        kind === "xlsx"
          ? await call("export.xlsx", payload)
          : kind === "pdf"
            ? await call("export.pdf", payload)
            : await call("export.md", payload);
      setResult(r);
    } catch (err) {
      setFailure(failureOf(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-6">
      <PageHeader
        title={t("exports.title")}
        description={t("exports.description")}
      />
      <div className="border-border bg-card grid grid-cols-2 gap-3 rounded-md border p-4 md:grid-cols-4">
        <Field label={t("exports.from")} htmlFor="ex-from">
          <Input
            id="ex-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="num h-8"
          />
        </Field>
        <Field label={t("exports.to")} htmlFor="ex-to">
          <Input
            id="ex-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="num h-8"
          />
        </Field>
        <Field label={t("exports.scope")} htmlFor="ex-scope">
          <SelectField
            id="ex-scope"
            value={scope}
            onValueChange={(value) => setScope(value as "all" | "subject")}
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="all">{t("exports.scope.all")}</SelectOption>
            <SelectOption value="subject">
              {t("exports.scope.subject")}
            </SelectOption>
          </SelectField>
        </Field>
        <Field label={t("tx.form.primarySubject")} htmlFor="ex-subject">
          <SelectField
            id="ex-subject"
            value={subjectId}
            onValueChange={(value) => setSubjectId(value)}
            disabled={scope !== "subject"}
            className="border-input bg-background h-8 w-full rounded-md border px-2 text-sm"
          >
            <SelectOption value="">—</SelectOption>
            {(subjects ?? []).map((s) => (
              <SelectOption key={s.id} value={s.id}>
                #{s.localNo} · {s.displayName}
              </SelectOption>
            ))}
          </SelectField>
        </Field>
        {vault?.seedInstalled ? (
          <label className="col-span-2 flex items-center gap-2 text-sm md:col-span-4">
            <Checkbox
              checked={includeSeed}
              onCheckedChange={(v) => setIncludeSeed(v === true)}
            />{" "}
            {t("exports.includeSeed")}
          </label>
        ) : null}
      </div>
      <div className="mt-4 flex gap-2" data-tour="export-buttons">
        <Button
          variant="outline"
          className="h-12 justify-start"
          disabled={busy !== null}
          onClick={() => void run("xlsx")}
        >
          <FileSpreadsheet aria-hidden /> {t("exports.xlsx")}
        </Button>
        <Button
          variant="outline"
          className="h-12 justify-start"
          disabled={busy !== null}
          onClick={() => void run("pdf")}
        >
          <FileType2 aria-hidden /> {t("exports.pdf")}
        </Button>
        <Button
          variant="outline"
          className="h-12 justify-start"
          disabled={busy !== null}
          onClick={() => void run("md")}
        >
          <FileText aria-hidden /> {t("exports.md")}
        </Button>
      </div>
      <button
        type="button"
        onClick={() => setDossier(true)}
        className="border-border bg-card hover:bg-accent/40 mt-4 flex w-full items-center gap-3 rounded-md border px-4 py-3 text-left transition-colors"
      >
        <Files className="text-muted-foreground size-5 shrink-0" aria-hidden />
        <span>
          <span className="block text-sm font-medium">
            {t("exports.dossier")}
          </span>
          <span className="text-muted-foreground block text-xs">
            {t("exports.dossierHint")}
          </span>
        </span>
      </button>
      <DossierDialog
        open={dossier}
        onOpenChange={setDossier}
        subjectId={scope === "subject" && subjectId ? subjectId : undefined}
      />
      <div className="mt-4 space-y-2">
        <ErrorBanner failure={failure} />
        {result ? (
          <div className="border-border flex flex-col items-start gap-2 bg-card rounded-md border px-4 py-3 text-sm">
            <p className="font-medium">
              {t("exports.done", { path: result.path })}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              {t("exports.rows", result.rows)}
            </p>
            {isElectron ? (
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void call("host.openPath", { path: result.path })
                  }
                >
                  {t("common.open")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void call("host.reveal", { path: result.path })
                  }
                >
                  <FolderOpen aria-hidden /> {t("common.reveal")}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {isElectron && vault?.path ? (
          <Button
            variant="link"
            size="sm"
            className="px-0"
            onClick={() =>
              void call("host.openPath", { path: `${vault.path}/exports` })
            }
          >
            {t("exports.folder")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
