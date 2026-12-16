import { DEFAULT_TIMEZONE } from "../schema/enums.ts";
export { DEFAULT_TIMEZONE };

/**
 * ISO-8601 with the offset of the given IANA timezone, seconds precision,
 * e.g. 2026-09-02T13:50:00+04:00. Files always carry an explicit offset so a
 * vault copied to another machine reads the same.
 */
export function nowIso(
  timezone: string = DEFAULT_TIMEZONE,
  date: Date = new Date(),
): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const local = `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`;
  return `${local}${offsetOf(timezone, date)}`;
}

/** "+04:00" style offset for a timezone at a given instant. */
export function offsetOf(timezone: string, date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  }).formatToParts(date);
  const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  if (raw === "GMT" || raw === "UTC") return "+00:00";
  const m = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(raw);
  if (!m) return "+00:00";
  const hh = m[2]!.padStart(2, "0");
  const mm = m[3] ?? "00";
  return `${m[1]}${hh}:${mm}`;
}

/** YYYY and MM of an ISO datetime as written (the offset already applied). */
export function monthKey(iso: string): { year: string; month: string } {
  return { year: iso.slice(0, 4), month: iso.slice(5, 7) };
}

export function isoDateOnly(iso: string): string {
  return iso.slice(0, 10);
}
