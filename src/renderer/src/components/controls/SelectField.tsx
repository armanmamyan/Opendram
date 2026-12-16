import type { ComponentProps, ReactNode } from "react";
import { cn } from "@apollo/ui";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EMPTY_OPTION } from "./empty-option";

type SelectFieldProps = Omit<
  ComponentProps<typeof SelectTrigger>,
  "value" | "onChange" | "children"
> & {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
  required?: boolean;
  name?: string;
};

export function SelectField({
  value,
  onValueChange,
  children,
  disabled,
  required,
  name,
  className,
  ...props
}: SelectFieldProps) {
  return (
    <Select
      value={value || EMPTY_OPTION}
      onValueChange={(next) => onValueChange(next === EMPTY_OPTION ? "" : next)}
      disabled={disabled}
      required={required}
      name={name}
    >
      <SelectTrigger
        {...props}
        data-desktop-control="select"
        className={cn("w-auto min-w-28", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        position="popper"
        sideOffset={4}
        className="max-h-72 max-w-[min(36rem,calc(100vw-2rem))]"
      >
        {children}
      </SelectContent>
    </Select>
  );
}
