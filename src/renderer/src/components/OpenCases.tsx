import { useI18n } from "@apollo/kit";
import { FolderOpen } from "lucide-react";
import { call } from "../lib/casp";
import { useOp } from "../lib/store";
import { useRouter } from "../lib/router";

/**
 * Unresolved cases for one customer or one transaction, shown where the
 * problem is so a failed check leads straight to its case.
 */
export function OpenCases({
  subjectId,
  txId,
}: {
  subjectId?: string;
  txId?: string;
}) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const { data } = useOp(
    () => call("case.list", { status: "all", subjectId, txId }),
    [subjectId, txId],
  );
  const open = (data ?? []).filter(
    (c) => c.status === "open" || c.status === "in_review",
  );
  if (open.length === 0) return null;
  return (
    <div
      role="status"
      className="border-warning/40 bg-warning/10 mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2 text-sm"
    >
      <FolderOpen className="size-4 shrink-0" aria-hidden />
      <span className="font-medium">
        {t("cases.openFor", { count: open.length })}
      </span>
      {open.map((c) => (
        <button
          key={c.id}
          type="button"
          className="text-left underline-offset-2 hover:underline"
          onClick={() => navigate(`/cases/${c.id}`)}
        >
          #{c.localNo} · {c.title}
        </button>
      ))}
    </div>
  );
}
