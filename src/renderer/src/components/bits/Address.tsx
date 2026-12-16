import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { shortAddress } from "../../lib/format";

export function Address({ value, full }: { value: string; full?: boolean }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="mono hover:text-foreground text-muted-foreground selectable inline-flex max-w-full items-center gap-1 truncate text-left"
      title={`${value} — ${t("common.copy")}`}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      <span className="truncate">{full ? value : shortAddress(value)}</span>
      {copied ? (
        <span className="text-success text-xs">{t("common.copied")}</span>
      ) : null}
    </button>
  );
}
