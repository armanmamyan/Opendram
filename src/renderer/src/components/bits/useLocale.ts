import { useI18n } from "@apollo/kit";
import type { Locale } from "@apollo/engine/schema";

export function useLocale(): Locale {
  return useI18n().locale as Locale;
}
