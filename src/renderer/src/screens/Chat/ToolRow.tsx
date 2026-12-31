import { useI18n } from "@apollo/kit";
import {
  ChevronRight,
  FileText,
  Loader2,
  PencilLine,
  Search,
  Terminal,
  Wrench,
} from "lucide-react";
import type { AiChatItem } from "../../../../shared/ai";

const ICONS = {
  command: Terminal,
  edit: PencilLine,
  read: FileText,
  search: Search,
  other: Wrench,
};

/** One thing the assistant did; its output opens on demand. */
export function ToolRow({
  item,
}: {
  item: Extract<AiChatItem, { type: "tool" }>;
}) {
  const { t } = useI18n();
  const Icon = ICONS[item.kind];
  const [firstLine = ""] = item.detail.split("\n");
  const more = item.output || item.detail !== firstLine;
  const line = (
    <>
      {item.status === "running" ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
      ) : (
        <Icon className="size-3.5 shrink-0" aria-hidden />
      )}
      <span className="shrink-0" title={item.title || undefined}>
        {item.kind === "other" && item.title
          ? item.title
          : t(`ai.tool.${item.kind}`)}
      </span>
      <code className="text-muted-foreground min-w-0 truncate">
        {firstLine}
      </code>
      {item.status === "done" ? null : (
        <span
          className={
            item.status === "failed"
              ? "text-destructive shrink-0"
              : "text-muted-foreground shrink-0"
          }
        >
          {t(`ai.tool.${item.status}`)}
        </span>
      )}
    </>
  );
  if (!more)
    return <div className="flex items-center gap-2 py-0.5 text-xs">{line}</div>;
  return (
    <details className="group text-xs">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded py-0.5">
        {line}
        <ChevronRight
          className="text-muted-foreground size-3.5 shrink-0 transition-transform group-open:rotate-90"
          aria-hidden
        />
      </summary>
      <pre
        tabIndex={0}
        className="bg-muted/60 mt-1.5 max-h-72 overflow-auto rounded-md border p-3 break-words whitespace-pre-wrap"
      >
        {[item.detail !== firstLine && item.detail, item.output]
          .filter(Boolean)
          .join("\n\n")}
      </pre>
    </details>
  );
}
