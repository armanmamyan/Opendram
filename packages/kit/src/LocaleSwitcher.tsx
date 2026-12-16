import { Languages, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { locales, localeMeta, useI18n } from "./i18n";

export function LocaleSwitcher({
  variant = "header",
  className,
}: {
  variant?: "header" | "plain";
  className?: string;
}) {
  const { locale, setLocale, t } = useI18n();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("common.language")}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-sm border px-2 py-1.5 text-xs font-medium transition-colors",
          variant === "header"
            ? "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"
            : "border-border/70 text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
          className,
        )}
      >
        <Languages className="size-3.5" aria-hidden />
        {localeMeta[locale].short}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuLabel className="text-xs">
          {t("common.language")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {locales.map((l) => (
          <DropdownMenuItem
            key={l}
            onSelect={() => setLocale(l)}
            className="justify-between"
          >
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm">{localeMeta[l].native}</span>
              <span className="text-muted-foreground font-mono text-[11px]">
                {localeMeta[l].htmlLang}
              </span>
            </span>
            {locale === l ? <Check className="text-primary size-3.5" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
