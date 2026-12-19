import { useId, useState } from "react";
import { useI18n } from "@apollo/kit";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "../../components/controls";
import {
  signInLink,
  type WorkspaceConnection,
} from "../../../../shared/workspace";

/** One reusable link that tells another device where this workspace is. */
export function WorkspaceConnectionDetails({
  connection,
}: {
  connection: WorkspaceConnection;
}) {
  const { t } = useI18n();
  const id = useId();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const link = signInLink(connection);
  return (
    <div className="text-sm">
      <h3 className="font-medium">{t("workspace.details")}</h3>
      <p className="text-muted-foreground mt-1 mb-2 text-xs">
        {t("workspace.detailsHint")}
      </p>
      <Button
        size="sm"
        variant="outline"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setState("copied");
          } catch {
            setState("failed");
          }
        }}
      >
        {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {t(state === "copied" ? "common.copied" : "workspace.signIn.copyLink")}
      </Button>
      {state === "failed" && (
        <div className="mt-2 grid gap-1">
          <label htmlFor={id} role="alert">
            {t("workspace.copyFailed")}
          </label>
          <Input
            readOnly
            autoFocus
            id={id}
            value={link}
            onFocus={(event) => event.currentTarget.select()}
          />
        </div>
      )}
    </div>
  );
}
