import { useId, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import type { SubjectListItem } from "@apollo/engine";
import { cn } from "@apollo/ui";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { Input } from "../../../components/controls";
import { KycBadge } from "../../../components/kyc";
import { fieldA11y } from "./deal-form";

/** Search customers by name, number or ID; the last option creates one. */
export function CustomerPicker({
  subjects,
  value,
  onChange,
  onCreate,
  error,
}: {
  subjects: SubjectListItem[];
  value: string;
  onChange: (id: string) => void;
  onCreate: () => void;
  error: string | null;
}) {
  const { t } = useI18n();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [picked, setActive] = useState(-1);
  const selected = subjects.find((s) => s.id === value);
  const a11y = fieldA11y("customer", error);

  if (selected)
    return (
      <div className="border-input flex min-h-8 items-center gap-2 rounded-md border px-2 py-1 text-sm">
        <span className="text-muted-foreground num text-xs">
          #{selected.localNo}
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">
          {selected.displayName}
        </span>
        <KycBadge
          status={selected.kycStatus}
          overridden={selected.kycOverridden}
        />
        <Button
          {...a11y}
          aria-labelledby={undefined}
          aria-label={`${t("deal.customerChange")}: ${selected.displayName}`}
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 px-2"
          onClick={() => {
            onChange("");
            setQuery("");
            requestAnimationFrame(() => input.current?.focus());
          }}
        >
          {t("deal.customerChange")}
        </Button>
      </div>
    );

  const q = query.trim().toLowerCase().replace(/^#/, "");
  const matches = (
    q
      ? subjects.filter(
          (s) =>
            s.displayName.toLowerCase().includes(q) ||
            s.legalName.toLowerCase().includes(q) ||
            String(s.localNo) === q ||
            s.id.toLowerCase().includes(q) ||
            (s.docNumber ?? "").toLowerCase().includes(q),
        )
      : subjects
  ).slice(0, 8);
  // The create option is always last.
  const count = matches.length + 1;
  // While the list is open a match is always highlighted, so Enter picks it.
  const active = !open
    ? -1
    : picked >= 0 && picked < count
      ? picked
      : matches.length > 0
        ? 0
        : -1;
  const choose = (index: number) => {
    setOpen(false);
    setActive(-1);
    if (index === matches.length) onCreate();
    else onChange(matches[index]!.id);
  };
  const optionId = (i: number) => `${listId}-${i}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <Input
          {...a11y}
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={
            open && active >= 0 ? optionId(active) : undefined
          }
          autoComplete="off"
          placeholder={t("deal.customerSearch")}
          value={query}
          className="h-8"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              const next =
                e.key === "ArrowDown"
                  ? (active + 1) % count
                  : active <= 0
                    ? count - 1
                    : active - 1;
              setActive(next);
              document
                .getElementById(optionId(next))
                ?.scrollIntoView({ block: "nearest" });
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (open && active >= 0) choose(active);
            } else if (e.key === "Escape" && open) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            } else if (e.key === "Tab") {
              setOpen(false);
            }
          }}
        />
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-64 p-1"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (e.target === input.current) e.preventDefault();
        }}
      >
        <div
          id={listId}
          role="listbox"
          aria-label={t("deal.customer")}
          className="max-h-64 overflow-auto"
        >
          {matches.length === 0 ? (
            <p className="text-muted-foreground px-3 py-2 text-xs">
              {t("deal.customerNone")}
            </p>
          ) : null}
          {matches.map((s, i) => (
            <div
              key={s.id}
              id={optionId(i)}
              role="option"
              aria-selected={active === i}
              onPointerDown={(e) => e.preventDefault()}
              onPointerMove={() => setActive(i)}
              onClick={() => choose(i)}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded px-3 py-1.5 text-sm",
                active === i && "bg-accent text-accent-foreground",
              )}
            >
              <span className="text-muted-foreground num w-10 shrink-0 text-xs">
                #{s.localNo}
              </span>
              <span className="min-w-0 flex-1 truncate">{s.displayName}</span>
              <KycBadge status={s.kycStatus} overridden={s.kycOverridden} />
            </div>
          ))}
          <div
            id={optionId(matches.length)}
            role="option"
            aria-selected={active === matches.length}
            onPointerDown={(e) => e.preventDefault()}
            onPointerMove={() => setActive(matches.length)}
            onClick={() => choose(matches.length)}
            className={cn(
              "border-border mt-1 flex cursor-pointer items-center gap-2 rounded border-t px-3 py-1.5 text-sm",
              active === matches.length && "bg-accent text-accent-foreground",
            )}
          >
            <Plus className="size-3.5" aria-hidden />
            {t("deal.customerCreate")}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
