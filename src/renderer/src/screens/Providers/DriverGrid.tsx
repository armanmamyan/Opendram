import { cn } from "@apollo/ui";
import { Check } from "lucide-react";
import { AI_DRIVERS, type AiDriverId } from "../../../../shared/ai";
import { ProviderIcon } from "../../components/ai";

/** The tools Open Dram knows, as cards. */
export function DriverGrid({
  label,
  value,
  onChange,
}: {
  label: string;
  value: AiDriverId;
  onChange: (value: AiDriverId) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2">
      {AI_DRIVERS.map((driver) => (
        <button
          key={driver.id}
          type="button"
          aria-pressed={driver.id === value}
          className={cn(
            "focus-visible:ring-ring flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-3 text-left text-sm font-medium focus-visible:ring-2 focus-visible:outline-none",
            driver.id === value
              ? "border-blue-500 bg-blue-500/10"
              : "hover:bg-accent/60",
          )}
          onClick={() => onChange(driver.id)}
        >
          <ProviderIcon driver={driver.id} className="size-5" />
          <span className="flex-1">{driver.label}</span>
          {driver.id === value ? (
            <Check className="size-4 text-blue-500" aria-hidden />
          ) : null}
        </button>
      ))}
    </div>
  );
}
