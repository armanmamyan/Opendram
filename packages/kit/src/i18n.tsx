import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export const locales = ["en", "ru", "hy"] as const;
export type Locale = (typeof locales)[number];

export const localeMeta: Record<
  Locale,
  { label: string; native: string; short: string; htmlLang: string }
> = {
  en: { label: "English", native: "English", short: "EN", htmlLang: "en" },
  ru: { label: "Russian", native: "Русский", short: "RU", htmlLang: "ru" },
  hy: { label: "Armenian", native: "Հայերեն", short: "HY", htmlLang: "hy" },
};

const STORAGE_KEY = "casp-os.locale";

export type Translate = (
  key: string,
  vars?: Record<string, string | number>,
) => string;

interface I18nValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: Translate;
}

const I18nContext = createContext<I18nValue | null>(null);

function readStored(): Locale {
  if (typeof window === "undefined") return "en";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return locales.includes(stored as Locale) ? (stored as Locale) : "en";
}

export function I18nProvider({
  children,
  dictionaries,
  fallback,
}: {
  children: ReactNode;
  dictionaries: Record<Locale, Record<string, string>>;
  fallback: Record<string, string>;
}) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => setLocaleState(readStored()), []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = localeMeta[locale].htmlLang;
  }, [locale]);

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      window.localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* storage unavailable */
    }
  }, []);

  const t = useCallback<Translate>(
    (key, vars) => {
      const table = dictionaries[locale];
      let out = table[key] ?? fallback[key] ?? String(key);
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          out = out.split(`{${k}}`).join(String(v));
        }
      }
      return out;
    },
    [dictionaries, fallback, locale],
  );

  const value = useMemo(
    () => ({ locale, setLocale, t }),
    [locale, setLocale, t],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

export function useT(): Translate {
  return useI18n().t;
}
