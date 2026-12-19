import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { cn } from "@apollo/ui";
import { Download, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { call } from "../lib/casp";
import { useApp } from "../lib/store";

/**
 * The way to a newer version, wherever the user is when they need one.
 * Quiet by default: it appears once an update is in hand or has failed to
 * download. With `required` (a ledger saved by a newer version) it always
 * shows, because the user cannot reach Help → About from the start screen.
 */
export function UpdateNotice({
  required = false,
  className,
}: {
  required?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const { update, host } = useApp();
  const [checked, setChecked] = useState(false);
  const { state, version } = update;
  const failed = state === "error";
  if (!required && state !== "ready" && !(failed && version)) return null;

  const text =
    state === "ready"
      ? t("update.ready", { version: version ?? "" })
      : state === "available" || state === "downloading"
        ? t("update.downloading", {
            version: version ?? "",
            percent: update.percent ?? 0,
          })
        : failed
          ? t("update.failed")
          : checked && state === "none"
            ? t("help.about.updateNone")
            : t("update.required");
  const downloadUrl = host?.downloadUrl;
  // Offer the installer page whenever the app is not updating itself.
  const manual =
    downloadUrl &&
    (failed || state === "unsupported" || (required && state !== "ready"));
  return (
    <div
      role="status"
      className={cn(
        "border-border bg-card space-y-2 rounded-md border p-3 text-sm",
        className,
      )}
    >
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        {state === "ready" ? (
          <Button size="sm" onClick={() => void call("update.install")}>
            <RefreshCw aria-hidden /> {t("update.install")}
          </Button>
        ) : null}
        {state !== "ready" &&
        state !== "downloading" &&
        state !== "available" &&
        state !== "unsupported" ? (
          <Button
            size="sm"
            variant="outline"
            disabled={state === "checking"}
            onClick={() => {
              setChecked(true);
              void call("update.check");
            }}
          >
            {t("help.about.update")}
          </Button>
        ) : null}
        {manual ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void call("host.openExternal", { url: downloadUrl })}
          >
            <Download aria-hidden /> {t("update.download")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
