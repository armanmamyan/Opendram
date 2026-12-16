import { forwardRef, type ComponentProps } from "react";
import { Input as BaseInput } from "@/components/ui/input";

/** Desktop controls share one surface, focus treatment and comfortable hit area. */
export const Input = forwardRef<
  HTMLInputElement,
  ComponentProps<typeof BaseInput>
>((props, ref) => (
  <BaseInput {...props} ref={ref} data-desktop-control="input" />
));
Input.displayName = "DesktopInput";
