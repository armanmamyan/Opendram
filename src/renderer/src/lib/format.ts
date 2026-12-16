import type { Locale } from "@apollo/engine/schema";

const LOCALE_TAG: Record<Locale, string> = {
  hy: "hy-AM",
  ru: "ru-RU",
  en: "en-GB",
};

/** ISO with offset → locale date-time; files keep ISO, the UI shows locale. */
export function fmtDateTime(
  iso: string | null | undefined,
  locale: Locale,
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

export function fmtDate(
  iso: string | null | undefined,
  locale: Locale,
): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    dateStyle: "medium",
  }).format(d);
}

/** Decimal string → grouped display, keeps the string's own precision. */
export function fmtMoney(
  v: string | null | undefined,
  ccy?: string | null,
): string {
  if (v === null || v === undefined || v === "") return "—";
  const [int, frac] = v.split(".");
  const neg = int!.startsWith("-");
  const digits = neg ? int!.slice(1) : int!;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, "\u2009");
  const out = `${neg ? "−" : ""}${grouped}${frac ? `.${frac}` : ""}`;
  return ccy ? `${out} ${ccy}` : out;
}

export function shortAddress(address: string, head = 6, tail = 4): string {
  return address.length > head + tail + 2
    ? `${address.slice(0, head)}…${address.slice(-tail)}`
    : address;
}

export function shortId(id: string): string {
  const i = id.indexOf("-");
  return i > 0 ? `${id.slice(0, i)}-…${id.slice(-4)}` : id;
}

/** Local ISO with the vault offset for datetime-local inputs (no seconds). */
export function toInputDateTime(iso: string): string {
  return iso.slice(0, 16);
}

/** datetime-local value + offset → ISO with offset. */
export function fromInputDateTime(local: string, offset: string): string {
  return `${local.length === 16 ? `${local}:00` : local}${offset}`;
}

export function offsetForTimezone(tz: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "longOffset",
    }).formatToParts(new Date());
    const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const m = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(raw);
    if (!m) return "+00:00";
    return `${m[1]}${m[2]!.padStart(2, "0")}:${m[3] ?? "00"}`;
  } catch {
    return "+04:00";
  }
}

export function nowLocalInput(tz: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}

/** Decimal string → integer minor units. Rejects extra fractional digits. */
export function decimalToMinor(
  amount: string,
  decimals: number,
): number | null {
  const v = amount.trim();
  if (!/^\d+(\.\d+)?$/.test(v) || decimals < 0) return null;
  const [whole, frac = ""] = v.split(".");
  if (frac.length > decimals) return null;
  const digits = `${whole}${frac.padEnd(decimals, "0")}`.replace(
    /^0+(?=\d)/,
    "",
  );
  if (digits.length > 15) return null;
  return Number(digits);
}

/** Integer minor units → a display decimal, without a binary float. */
export function formatMinor(
  amount: number | null | undefined,
  decimals: number | null | undefined,
  asset?: string | null,
): string {
  if (amount == null || decimals == null) return "—";
  const neg = amount < 0;
  const digits = String(Math.abs(amount)).padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals) || "0";
  const frac = decimals > 0 ? `.${digits.slice(-decimals)}` : "";
  const text = `${neg ? "-" : ""}${whole}${frac}`;
  return asset ? `${text} ${asset}` : text;
}
