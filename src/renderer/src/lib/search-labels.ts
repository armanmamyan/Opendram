import type { SearchHit } from "@apollo/engine";
import type { Locale } from "@apollo/engine/schema";
import { enumLabel } from "../i18n";
import { fmtDateTime } from "./format";

/** Translate only the slots populated by engine enums, never names or addresses. */
export function searchLabels(hit: SearchHit, locale: Locale) {
  const { title, subtitle, type } = hit;
  if (type === "tx") {
    return {
      title: title.replace(/^\S+/, (direction) => enumLabel(direction, locale)),
      subtitle: /^\d{4}-\d{2}-\d{2}T\d{2}:/.test(subtitle)
        ? fmtDateTime(subtitle, locale)
        : subtitle,
    };
  }
  const parts = subtitle.split(" · ");
  return {
    title,
    subtitle: parts
      .map((part, i) =>
        type === "wallet" && i > 0 ? part : enumLabel(part, locale),
      )
      .join(" · "),
  };
}
