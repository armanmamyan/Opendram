import { forwardRef, type ComponentProps } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "@apollo/ui";

export const Checkbox = forwardRef<
  HTMLButtonElement,
  ComponentProps<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    {...props}
    ref={ref}
    data-desktop-control="checkbox"
    className={cn(
      "peer grid size-[18px] shrink-0 cursor-pointer place-items-center rounded border",
      className,
    )}
  >
    <CheckboxPrimitive.Indicator className="grid place-items-center">
      {props.checked === "indeterminate" ? (
        <Minus className="size-3.5" />
      ) : (
        <Check className="size-3.5" strokeWidth={3} />
      )}
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = "DesktopCheckbox";
