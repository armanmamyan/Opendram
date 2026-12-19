import { useI18n } from "@apollo/kit";
import { RecordNotes } from "../../components/RecordNotes";
import { ErrorBanner } from "../../components/bits";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";

export function NotesEditor({ id, seed }: { id: string; seed: boolean }) {
  const { t } = useI18n();
  const { data, error, reload } = useOp(
    () => call("subject.get", { id }),
    [id],
  );
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">{t("subjects.notesHint")}</p>
      {error && <ErrorBanner message={error} />}
      {data && (
        <RecordNotes
          key={id}
          body={data.body}
          revision={data.meta.rev}
          readOnly={seed}
          reload={reload}
          save={(body, expectedRevision) =>
            call("subject.upsert", {
              expectedRevision,
              subject: {
                id,
                kind: data.meta.kind,
                displayName: data.meta.displayName,
                body,
              },
            })
          }
        />
      )}
    </div>
  );
}
