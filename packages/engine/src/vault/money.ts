import Big from "big.js";

/** Decimal-string arithmetic. Never returns a JS number to callers. */
export function mul(a: string, b: string): string {
  return new Big(a).times(new Big(b)).toString();
}

export function add(a: string, b: string): string {
  return new Big(a).plus(new Big(b)).toString();
}

export function isDecimal(v: unknown): v is string {
  return typeof v === "string" && /^-?\d+(\.\d+)?$/.test(v);
}

/** Round to fixed decimals for display; keeps trailing zeros. */
export function toFixed(v: string, decimals: number): string {
  return new Big(v).toFixed(decimals);
}

export function compare(a: string, b: string): number {
  return new Big(a).cmp(new Big(b));
}
