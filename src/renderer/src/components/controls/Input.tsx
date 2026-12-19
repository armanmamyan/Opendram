import { forwardRef, type ComponentProps } from "react";
import { useI18n } from "@apollo/kit";
import { Input as BaseInput } from "@/components/ui/input";

/** Electron's built-in validation messages follow the OS language. */
export const Input = forwardRef<
  HTMLInputElement,
  ComponentProps<typeof BaseInput>
>(({ onInvalid, onInput, ...props }, ref) => {
  const { t } = useI18n();
  return (
    <BaseInput
      {...props}
      ref={ref}
      data-desktop-control="input"
      onInvalid={(event) => {
        const input = event.currentTarget;
        const validity = input.validity;
        input.setCustomValidity(
          validity.badInput
            ? t("common.invalidField")
            : validity.valueMissing
              ? t("common.required")
              : validity.typeMismatch && input.type === "email"
                ? t("workspace.error.INVALID_EMAIL")
                : validity.rangeUnderflow
                  ? t("common.minimum", { min: input.min })
                  : validity.rangeOverflow
                    ? t("common.maximum", { max: input.max })
                    : t("common.invalidField"),
        );
        onInvalid?.(event);
      }}
      onInput={(event) => {
        event.currentTarget.setCustomValidity("");
        onInput?.(event);
      }}
    />
  );
});
Input.displayName = "DesktopInput";
