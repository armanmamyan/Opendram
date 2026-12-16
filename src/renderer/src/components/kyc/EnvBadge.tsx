import type { SumsubEnvironment } from "@apollo/engine/schema";
import { enumLabel } from "../../i18n";
import { useLocale } from "../bits";

export function EnvBadge({ env }: { env: SumsubEnvironment }) {
  const locale = useLocale();
  return (
    <span
      className="desktop-status"
      data-tone={env === "production" ? "positive" : "caution"}
    >
      {enumLabel(env, locale)}
    </span>
  );
}
