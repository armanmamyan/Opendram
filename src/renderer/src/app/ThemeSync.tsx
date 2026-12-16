import { useEffect } from "react";
import { useI18n, type Locale } from "@apollo/kit";
import { useApp } from "../lib/store";

/** Applies OS/override theme and vault locale to the document. */
export function ThemeSync() {
  const { settings, vault } = useApp();
  const { setLocale, locale } = useI18n();
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = settings?.theme ?? "system";
      const dark = theme === "dark" || (theme === "system" && mq.matches);
      document.documentElement.classList.toggle("dark", dark);
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings?.theme]);
  useEffect(() => {
    const want = (vault?.locale ?? settings?.locale) as
      Locale | null | undefined;
    if (want && want !== locale) setLocale(want);
  }, [vault?.locale, settings?.locale, locale, setLocale]);
  return null;
}
