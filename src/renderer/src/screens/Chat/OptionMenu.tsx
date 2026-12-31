import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface MenuOption {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
}

/** A quiet button under the message box that opens a list of choices. */
export function OptionMenu({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: MenuOption[];
  onChange: (value: string) => void;
}) {
  const current = options.find((o) => o.value === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring flex h-7 max-w-48 min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs focus-visible:ring-2 focus-visible:outline-none"
          aria-label={`${label}: ${current?.label ?? ""}`}
        >
          {current?.icon}
          <span className="truncate">{current?.label ?? label}</span>
          <ChevronDown className="size-3 shrink-0" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side="top"
        className="max-h-80 max-w-80 min-w-52 overflow-y-auto"
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((o) => (
            <DropdownMenuRadioItem
              key={o.value}
              value={o.value}
              className="cursor-pointer gap-2"
            >
              {o.icon}
              <span className="min-w-0">
                <span className="block truncate">{o.label}</span>
                {o.hint ? (
                  <span className="text-muted-foreground block text-xs">
                    {o.hint}
                  </span>
                ) : null}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
