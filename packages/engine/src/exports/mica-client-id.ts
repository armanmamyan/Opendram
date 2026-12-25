import type { Subject } from "../schema/index.ts";
import { iso2ToIso3 } from "./iso3166.ts";

/**
 * Client identification codes of Delegated Regulation (EU) 2025/1140: LEI for
 * legal entities, Art. 9 for natural persons. Anything the vault cannot
 * support yields a blank code, never a stand-in.
 */

export interface ClientCode {
  code: string;
  /** Where the code came from, or why it is blank. */
  basis: string;
}

const LEI_RE = /^[A-Z0-9]{18}[0-9]{2}$/;

/** Annex II of Delegated Regulation (EU) 2017/590 gives these no CONCAT option. */
const NO_CONCAT = new Set(["EE", "ES", "IS", "IT", "MT", "PL"]);

/** Surname particles written as separate leading words; longest match first. */
const PREFIXES = [
  "mhic giolla",
  "von dem",
  "von den",
  "von der",
  "van den",
  "van der",
  "auf dem",
  "aus der",
  "van de",
  "de la",
  "de le",
  "mhac",
  "mhic",
  "auf",
  "del",
  "dos",
  "mac",
  "mic",
  "nic",
  "van",
  "vom",
  "von",
  "am",
  "da",
  "de",
  "di",
  "do",
  "du",
  "im",
  "la",
  "le",
  "mc",
  "ni",
  "ua",
  "ui",
  "d",
  "o",
];

/** ISO 3166-1 alpha-2. XK is in our table but only user-assigned in ISO. */
function isAlpha2(code: string): boolean {
  return code !== "XK" && iso2ToIso3(code) !== code && code !== "unknown";
}

function isRealDate(date: string): boolean {
  const d = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

function stripAccents(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").trim();
}

function dropPrefix(surname: string): string {
  const lower = surname.toLowerCase();
  const hit = PREFIXES.find((p) => lower.startsWith(`${p} `));
  return hit ? surname.slice(hit.length).trim() : surname;
}

/** Five characters A-Z, padded with "#"; null when the rules do not settle it. */
function fiveChars(name: string): string | null {
  const words = stripAccents(name)
    .split(/\s+/)
    .map((w) => w.replace(/[\p{P}\p{S}\u02BC]/gu, ""))
    .filter(Boolean);
  const all = words.join("");
  // Letters without a plain accent decomposition (ß, Ł, Ø, other scripts)
  // have no mapping in Art. 9, so they are not guessed.
  if (!/^[A-Za-z]+$/.test(all)) return null;
  // "Jean Paul" could be read as JEAN# or JEANP.
  if (words.length > 1 && words[0]!.length < 5) return null;
  return all.slice(0, 5).toUpperCase().padEnd(5, "#");
}

/** Art. 9(6)-(7) fallback: nationality + YYYYMMDD + 5 + 5 characters, or "". */
export function concatId(
  s: Pick<Subject, "nationality" | "dob" | "firstName" | "lastName">,
): string {
  if (!isAlpha2(s.nationality) || NO_CONCAT.has(s.nationality)) return "";
  if (!s.dob || !isRealDate(s.dob)) return "";
  const first = fiveChars(s.firstName);
  const last = fiveChars(dropPrefix(stripAccents(s.lastName)));
  if (!first || !last) return "";
  return `${s.nationality}${s.dob.replaceAll("-", "")}${first}${last}`;
}

function extra(s: Subject, key: string): string {
  const v = s.extras?.[key];
  return typeof v === "string" ? v.trim() : "";
}

export function clientCode(s: Subject | undefined): ClientCode {
  if (!s) return { code: "", basis: "blank: no client record" };
  if (s.kind === "legal_entity") {
    const lei = extra(s, "lei").toUpperCase();
    return LEI_RE.test(lei)
      ? { code: lei, basis: "LEI" }
      : { code: "", basis: "blank: no valid LEI recorded" };
  }
  const recorded = extra(s, "micaClientId");
  if (recorded) return { code: recorded, basis: "recorded identifier" };
  const concat = concatId(s);
  return concat
    ? { code: concat, basis: "CONCAT" }
    : {
        code: "",
        basis: "blank: no identifier recorded and CONCAT cannot be built",
      };
}

/** Table 2 field 41: only when residence differs from nationality. */
export function residenceCode(s: Subject | undefined): string {
  if (!s) return "";
  if (s.kind === "legal_entity") return "NOAP";
  if (!isAlpha2(s.residency) || !isAlpha2(s.nationality)) return "";
  return s.residency === s.nationality ? "NOAP" : s.residency;
}
