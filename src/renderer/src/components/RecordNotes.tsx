import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { errorText } from "../lib/casp";
import { useNavigationGuard } from "../lib/router";

export function RecordNotes({
  body,
  revision,
  readOnly,
  save,
  reload,
}: {
  body: string;
  revision: number;
  readOnly: boolean;
  save: (text: string, revision: number) => Promise<unknown>;
  reload: () => void;
}) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<{ text: string; revision: number } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const conflict = draft && draft.revision !== revision;
  useNavigationGuard(draft !== null);
  async function submit() {
    if (!draft || conflict || saving) return;
    setSaving(true);
    setError(null);
    try {
      await save(draft.text, draft.revision);
      setDraft(null);
      reload();
    } catch (err) {
      setError(err);
      reload();
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="space-y-2">
      <Textarea
        value={draft?.text ?? body}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(
            text === body
              ? null
              : { text, revision: draft?.revision ?? revision },
          );
          setError(null);
        }}
        readOnly={readOnly || saving}
        className="notes min-h-[280px] font-[inherit]"
        spellCheck={false}
      />
      {conflict ? (
        <div
          role="alert"
          className="border-warning space-y-2 rounded-md border p-3 text-sm"
        >
          <p>{t("workspace.notesConflict")}</p>
          <p className="bg-muted max-h-52 overflow-auto whitespace-pre-wrap break-words p-2">
            {body || "—"}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setDraft(null);
              setError(null);
            }}
          >
            {t("workspace.discardNotes")}
          </Button>
        </div>
      ) : error ? (
        <p role="alert" className="text-destructive text-sm">
          {errorText(error, locale)}
        </p>
      ) : null}
      {!readOnly && (
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={!draft || saving || !!conflict}
            onClick={submit}
          >
            {t("common.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
