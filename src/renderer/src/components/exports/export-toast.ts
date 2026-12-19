import { toast } from "sonner";
import type { Translate } from "@apollo/kit";
import { call, isElectron } from "../../lib/casp";

/** Toast for a finished export: the path, with Open and Show in folder. */
export function exportSavedToast(t: Translate, path: string, detail?: string) {
  toast.success(t("export.saved"), {
    description: detail ? `${detail}\n${path}` : path,
    duration: 8000,
    // Sonner puts the text and both buttons in one row, so long (e.g. Armenian)
    // labels crush the text into a narrow column. Lay it out as a column
    // instead: title, path, then the buttons on their own row, all starting at
    // the text's left edge (icon 16px - 3px + 4px margins + 6px gap = 23px).
    // Sonner's styles are unlayered, so overriding them needs `!`.
    classNames: {
      toast: "flex-wrap items-start! gap-y-3!",
      icon: "mt-0.5",
      content: "basis-[calc(100%-24px)]!",
      description: "[overflow-wrap:anywhere]",
      cancelButton: "ml-[23px]!",
      actionButton: "ml-0!",
    },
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
