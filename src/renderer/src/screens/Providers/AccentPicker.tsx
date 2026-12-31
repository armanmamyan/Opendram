import { useState } from "react";
import { useI18n } from "@apollo/kit";
import { Ban, Plus } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AI_ACCENTS } from "../../../../shared/ai";

/** The small colour button beside a provider's name. */
export function AccentPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const choose = (next: string | null) => {
    onChange(next);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="border-input text-muted-foreground hover:text-foreground focus-visible:ring-ring flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-dashed focus-visible:ring-2 focus-visible:outline-none"
          style={
            value
              ? { background: value, borderStyle: "solid", borderColor: value }
              : undefined
          }
          aria-label={t("ai.field.accent")}
          title={t("ai.field.accent")}
        >
          {value ? null : <Plus className="size-3.5" aria-hidden />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            className="border-input text-muted-foreground flex size-6 cursor-pointer items-center justify-center rounded-full border"
            aria-label={t("ai.field.noAccent")}
            aria-pressed={value === null}
            onClick={() => choose(null)}
          >
            <Ban className="size-3.5" aria-hidden />
          </button>
          {AI_ACCENTS.map((color, i) => (
            <button
              key={color}
              type="button"
              className="aria-pressed:ring-ring ring-offset-popover size-6 cursor-pointer rounded-full ring-offset-2 aria-pressed:ring-2"
              style={{ background: color }}
              aria-label={t("ai.field.accentN", { n: i + 1 })}
              aria-pressed={value === color}
              onClick={() => choose(color)}
            />
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
