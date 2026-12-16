import { toast } from "sonner";
import type { Translate } from "@apollo/kit";
import { call, isElectron } from "../../lib/casp";

/** Toast for a finished export: the path, with Open and Show in folder. */
export function exportSavedToast(t: Translate, path: string, detail?: string) {
  toast.success(t("export.saved"), {
    description: detail ? `${detail}\n${path}` : path,
    duration: 8000,
    ...(isElectron
      ? {
          action: {
            label: t("export.open"),
            onClick: () => void call("host.openPath", { path }),
          },
          cancel: {
            label: t("export.reveal"),
            onClick: () => void call("host.reveal", { path }),
          },
        }
      : {}),
  });
}
