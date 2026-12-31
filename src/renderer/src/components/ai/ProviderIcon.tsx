import { cn } from "@apollo/ui";
import type { AiDriverId } from "../../../../shared/ai";
import { PROVIDER_LOGOS } from "./provider-logos";

/** A tool's mark; the accent dot tells two accounts of one tool apart. */
export function ProviderIcon({
  driver,
  accent,
  className,
}: {
  driver: AiDriverId;
  accent?: string | null;
  className?: string;
}) {
  const logo = PROVIDER_LOGOS[driver];
  return (
    <span className={cn("relative inline-flex size-4 shrink-0", className)}>
      <svg
        viewBox={logo.viewBox}
        fill={logo.color ?? "currentColor"}
        fillRule="evenodd"
        className="size-full"
        aria-hidden
      >
        {logo.paths.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {accent ? (
        <span
          className="ring-background absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-1"
          style={{ background: accent }}
        />
      ) : null}
    </span>
  );
}
