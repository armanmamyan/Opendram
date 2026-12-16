import type { Tone } from "@apollo/kit";
import { enumLabel } from "../../i18n";
import { useLocale } from "./useLocale";

function toneFor(
  kind:
    "kyc" | "risk" | "tx" | "subject" | "case" | "screening" | "kyt" | "order",
  value: string,
): Tone {
  switch (kind) {
    case "kyc":
      return value === "approved"
        ? "positive"
        : value === "pending" || value === "link_issued"
          ? "info"
          : value === "not_started"
            ? "neutral"
            : value === "need_docs" || value === "expired"
              ? "caution"
              : "critical";
    case "kyt":
    case "risk":
      return value === "low"
        ? "positive"
        : value === "medium"
          ? "caution"
          : "critical";
    case "tx":
      return value === "posted"
        ? "positive"
        : value === "draft"
          ? "neutral"
          : value === "adjustment"
            ? "info"
            : "critical";
    case "subject":
      return value === "active"
        ? "positive"
        : value === "draft"
          ? "neutral"
          : value === "frozen"
            ? "caution"
            : "critical";
    case "case":
      return value === "open"
        ? "caution"
        : value === "in_review"
          ? "info"
          : "neutral";
    case "order":
      return value === "fulfilled"
        ? "positive"
        : value === "cancelled"
          ? "neutral"
          : value === "requested"
            ? "info"
            : "caution";
    case "screening":
      return value === "clear"
        ? "positive"
        : value === "hit"
          ? "critical"
          : value === "error"
            ? "caution"
            : "neutral";
  }
}

export function Pill({
  kind,
  value,
}: {
  kind: Parameters<typeof toneFor>[0];
  value: string;
}) {
  const locale = useLocale();
  return (
    <span className="desktop-status" data-tone={toneFor(kind, value)}>
      {enumLabel(value, locale)}
    </span>
  );
}
