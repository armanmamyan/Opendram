import { cn } from "@apollo/ui";
import { fmtMoney } from "../../lib/format";

export function Money({
  value,
  ccy,
  className,
}: {
  value: string | null | undefined;
  ccy?: string | null;
  className?: string;
}) {
  return <span className={cn("num", className)}>{fmtMoney(value, ccy)}</span>;
}
