import { useContext, type ComponentProps } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useI18n } from "@apollo/kit";
import { X } from "lucide-react";
import { CloseContext } from "./close-context";

export function RecordDialogContent({
  children,
  className: _className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  const close = useContext(CloseContext);
  const { t } = useI18n();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/10" />
      <DialogPrimitive.Content
        {...props}
        aria-describedby={undefined}
        className="record-form-panel"
        onInvalidCapture={(e) => {
          const target = e.target as HTMLElement;
          const details = target.closest("details");
          if (details) details.open = true;
          requestAnimationFrame(() => target.focus());
        }}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <div className="record-form-scroll">{children}</div>
        <button
          className="record-form-close desktop-icon-button"
          onClick={close}
          aria-label={t("common.close")}
        >
          <X aria-hidden />
        </button>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
