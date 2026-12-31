import { useI18n } from "@apollo/kit";
import { refRateText, type RefRateKey } from "./ref-rate";
import { useApp } from "./store";

/** `t` for copy that names the active pack's reference rate and currency. */
export function useRefRateText(): (
  key: RefRateKey,
  vars?: Record<string, string | number>,
) => string {
  const { t, locale } = useI18n();
  const { pack } = useApp();
  return (key, vars) => refRateText(key, { t, pack, locale }, vars);
}
