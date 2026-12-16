import { useState, useEffect, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useI18n } from "@apollo/kit";
import { ConfirmDialog } from "../bits";
import { CloseContext } from "./close-context";

export function RecordDialog({
  open,
  onOpenChange,
  dirty,
  busy = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dirty: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!open || !dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [open, dirty]);
  const requestClose = () => {
    if (busy) return;
    if (dirty) setConfirm(true);
    else onOpenChange(false);
  };
  return (
    <CloseContext.Provider value={requestClose}>
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(value) => (value ? onOpenChange(true) : requestClose())}
      >
        {children}
      </DialogPrimitive.Root>
      <ConfirmDialog
        open={open && confirm}
        onOpenChange={setConfirm}
        title={t("desktop.unsavedTitle")}
        body={t("desktop.unsavedBody")}
        confirmLabel={t("desktop.discard")}
        onConfirm={() => {
          setConfirm(false);
          onOpenChange(false);
        }}
      />
    </CloseContext.Provider>
  );
}
