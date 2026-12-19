import { DEFAULT_NAMING, type Naming } from "@apollo/engine/schema";
import type { Locale } from "@apollo/kit";
import { dictionaries } from "../i18n";

// naming.yaml holds the translated defaults of the vault's locale. Only a
// nonstandard label is a customization. Never rewrite the vault on display.
export function localizedNaming(saved: Naming, locale: Locale): Naming {
  const names = { ...saved };
  for (const key of Object.keys(names) as (keyof Naming)[]) {
    const label = "settings.naming." + key;
    if (
      Object.values(DEFAULT_NAMING).some(
        (defaults) => defaults[key] === saved[key],
      ) ||
      Object.values(dictionaries).some((dict) => dict[label] === saved[key])
    ) {
      names[key] = dictionaries[locale][label] ?? saved[key];
    }
  }
  return names;
}
