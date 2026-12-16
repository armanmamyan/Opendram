import { useId, useRef, useState, type ComponentProps } from "react";
import { cn } from "@apollo/ui";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { Input } from "./Input";

/** Editable asset/currency suggestions: custom listbox, arbitrary codes still allowed. */
export function SuggestionInput({
  value,
  onValueChange,
  suggestions,
  formatOption,
  ...props
}: Omit<ComponentProps<typeof Input>, "value" | "onChange" | "role"> & {
  value: string;
  onValueChange: (value: string) => void;
  suggestions: readonly string[];
  /** Shown in the list. The stored value stays the suggestion id. */
  formatOption?: (value: string) => string;
}) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const labelOf = (option: string) => formatOption?.(option) ?? option;
  const options = suggestions.filter((option) => {
    const q = value.toLowerCase();
    return (
      option.toLowerCase().includes(q) ||
      labelOf(option).toLowerCase().includes(q)
    );
  });
  const expanded = open && options.length > 0;
  const choose = (option: string) => {
    onValueChange(option);
    setOpen(false);
    setActive(-1);
    input.current?.focus();
  };
  return (
    <Popover open={expanded} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          {...props}
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={expanded}
          aria-controls={expanded ? listId : undefined}
          aria-activedescendant={
            expanded && active >= 0 ? `${listId}-${active}` : undefined
          }
          autoComplete="off"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onValueChange(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              const next =
                event.key === "ArrowDown"
                  ? (active + 1) % Math.max(options.length, 1)
                  : active <= 0
                    ? options.length - 1
                    : active - 1;
              setActive(next);
              document
                .getElementById(`${listId}-${next}`)
                ?.scrollIntoView({ block: "nearest" });
            } else if (
              event.key === "Enter" &&
              expanded &&
              active >= 0 &&
              options[active]
            ) {
              event.preventDefault();
              choose(options[active]);
            } else if (event.key === "Escape" && expanded) {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (event.key === "Tab") {
              setOpen(false);
            }
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-40 p-1"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (event.target === input.current) event.preventDefault();
        }}
      >
        <div
          id={listId}
          role="listbox"
          aria-label={props["aria-label"]}
          className="max-h-56 overflow-auto"
        >
          {options.map((option, index) => (
            <div
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={active === index}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(option)}
              className={cn(
                "mono cursor-pointer rounded px-3 py-2",
                active === index && "bg-accent text-accent-foreground",
              )}
            >
              {labelOf(option)}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
