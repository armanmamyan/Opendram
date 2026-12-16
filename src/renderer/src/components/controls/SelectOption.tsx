import type { ComponentProps } from "react";
import { SelectItem } from "@/components/ui/select";
import { EMPTY_OPTION } from "./empty-option";

export function SelectOption({
  value,
  children,
  ...props
}: ComponentProps<typeof SelectItem>) {
  return (
    <SelectItem
      {...props}
      value={value || EMPTY_OPTION}
      className="min-h-9 cursor-pointer rounded px-3 pr-8"
    >
      {children}
    </SelectItem>
  );
}
