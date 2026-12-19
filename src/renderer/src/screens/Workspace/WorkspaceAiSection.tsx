import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import type { WorkspaceAiReview } from "../../../../shared/workspace";
import { Checkbox, SelectField, SelectOption } from "../../components/controls";
import { call, CaspError } from "../../lib/casp";
import { useOp } from "../../lib/store";

type Group = "subjects" | "wallets" | "cases";

export function WorkspaceAiSection() {
  const { t } = useI18n();
  const [group, setGroup] = useState<Group>("subjects");
  const [selected, setSelected] = useState<string[]>([]);
  const [folder, setFolder] = useState<string | null>(null);
  const [review, setReview] = useState<WorkspaceAiReview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failure, setFailure] = useState("");
  const { data } = useOp(async () => {
    if (group === "subjects")
      return (await call("subject.list")).map((item) => ({
        id: item.id,
        label: item.displayName,
      }));
    if (group === "wallets")
      return (await call("wallet.list")).map((item) => ({
        id: item.id,
        label: item.label || item.address,
      }));
    return (await call("case.list")).map((item) => ({
      id: item.id,
      label: item.title,
    }));
  }, [group]);

  async function run(action: () => Promise<void>) {
    setFailure("");
    setMessage("");
    setBusy(true);
    try {
      await action();
    } catch (error) {
      const code = error instanceof CaspError ? error.failure.detail : null;
      const key = code ? `workspace.error.${code}` : "";
      const translated = key ? t(key) : "";
      setFailure(
        translated && translated !== key ? translated : t("workspace.failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border-border bg-card space-y-3 rounded-md border p-4 text-sm">
      <p className="text-muted-foreground">{t("workspace.ai.hint")}</p>
      <label className="flex items-center gap-2">
        {t("workspace.ai.group")}
        <SelectField
          value={group}
          onValueChange={(next) => setGroup(next as Group)}
        >
          <SelectOption value="subjects">{t("nav.subjects")}</SelectOption>
          <SelectOption value="wallets">{t("nav.wallets")}</SelectOption>
          <SelectOption value="cases">{t("nav.cases")}</SelectOption>
        </SelectField>
      </label>
      {data?.length ? (
        <ul className="border-border max-h-44 divide-y overflow-auto rounded-md border">
          {data.map(({ id, label }) => {
            const filename = `${group}/${id}.md`;
            return (
              <li key={filename}>
                <label className="flex items-center gap-2 px-3 py-2">
                  <Checkbox
                    checked={selected.includes(filename)}
                    disabled={busy}
                    onCheckedChange={(checked) =>
                      setSelected((items) =>
                        checked
                          ? [...items, filename]
                          : items.filter((item) => item !== filename),
                      )
                    }
                  />
                  <span>{label}</span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={busy || selected.length > 100}
          onClick={() =>
            void run(async () => {
              const result = await call("workspace.ai.create", {
                selection: selected,
              });
              if (result.path) {
                setFolder(result.path);
                setReview(null);
              }
            })
          }
        >
          {t("workspace.ai.create", { count: selected.length })}
        </Button>
        {folder && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setReview(await call("workspace.ai.review"));
              })
            }
          >
            {t("workspace.ai.review")}
          </Button>
        )}
      </div>
      {folder && (
        <p className="text-muted-foreground break-all text-xs">{folder}</p>
      )}
      {failure && (
        <p role="alert" className="text-destructive">
          {failure}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {review && (
        <>
          {!review.changes.length && <p>{t("workspace.ai.noChanges")}</p>}
          {review.changes.map((change) => (
            <details
              key={change.name}
              className="border-border rounded-md border p-3"
            >
              <summary className="cursor-pointer break-all">
                {change.name}
              </summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <p>{t("workspace.ai.before")}</p>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">
                    {change.before}
                  </pre>
                </div>
                <div>
                  <p>{t("workspace.ai.after")}</p>
                  <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">
                    {change.after}
                  </pre>
                </div>
              </div>
            </details>
          ))}
          {!!review.changes.length && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await call("workspace.ai.apply");
                  setMessage(
                    t("workspace.ai.applied", { count: result.applied }),
                  );
                  setReview(null);
                  setFolder(null);
                })
              }
            >
              {t("workspace.ai.apply")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
