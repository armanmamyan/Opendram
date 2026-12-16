export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  scope: string;
  severity?: "info" | "notice" | "elevated";
  ip?: string;
  channel?: "Console" | "API" | "System" | "Portal";
  detail?: string;
}

function digest(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 + c + 0x9e3779b9, 0x85ebca6b) >>> 0;
  }
  return (
    "0x" + h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0")
  );
}

export function canonicalPayload(e: AuditEvent): string {
  return [
    e.id,
    e.at,
    e.actor,
    e.action,
    e.target,
    e.scope,
    e.severity ?? "info",
    e.channel ?? "System",
    e.ip ?? "internal",
    e.detail ?? "",
  ].join("|");
}

export interface ChainLink {
  event: AuditEvent;
  index: number;
  prevHash: string;
  hash: string;
}

export const GENESIS = "0x0000000000000000";

export function buildChain(events: AuditEvent[]): ChainLink[] {
  const ordered = [...events].sort((a, b) => a.at.localeCompare(b.at));
  const links: ChainLink[] = [];
  let prevHash = GENESIS;
  ordered.forEach((event, index) => {
    const hash = digest(prevHash + "\n" + canonicalPayload(event));
    links.push({ event, index, prevHash, hash });
    prevHash = hash;
  });
  return links;
}

export type LinkStatus = "pass" | "fail" | "broken";

export interface LinkResult {
  link: ChainLink;
  status: LinkStatus;
  storedHash: string;
  recomputedHash: string;
  note: string;
}

export interface VerificationReport {
  results: LinkResult[];
  passed: number;
  failed: number;
  broken: number;
  ok: boolean;
  head: string;
  startedAt: string;
  durationMs: number;
}

export function verifyChainLinks(
  chain: ChainLink[],
  options: { tamperEventId?: string | undefined } = {},
): VerificationReport {
  const started = Date.now();
  const results: LinkResult[] = [];
  let prevHash = GENESIS;
  let brokenFrom = false;

  for (const link of chain) {
    const tampered = options.tamperEventId === link.event.id;
    const payload = tampered
      ? canonicalPayload({
          ...link.event,
          detail: (link.event.detail ?? "") + " [modified]",
        })
      : canonicalPayload(link.event);
    const recomputedHash = digest(prevHash + "\n" + payload);

    let status: LinkStatus = "pass";
    let note = "Payload digest matches the sealed entry hash.";
    if (recomputedHash !== link.hash) {
      status = brokenFrom ? "broken" : "fail";
      note = brokenFrom
        ? "Link invalid because an earlier entry no longer matches its seal."
        : "Recomputed digest differs from the sealed hash — entry content changed after sealing.";
      brokenFrom = true;
    } else if (link.prevHash !== prevHash) {
      status = "broken";
      note = "Predecessor hash pointer does not match the previous link.";
      brokenFrom = true;
    }

    if (status === "pass" && brokenFrom) {
      status = "broken";
      note =
        "Link inherits a broken predecessor; the chain cannot be trusted from here on.";
    }

    results.push({ link, status, storedHash: link.hash, recomputedHash, note });
    prevHash = link.hash;
  }

  const passed = results.filter((r) => r.status === "pass").length;
  const failed = results.filter((r) => r.status === "fail").length;
  const broken = results.filter((r) => r.status === "broken").length;

  return {
    results,
    passed,
    failed,
    broken,
    ok: failed === 0 && broken === 0,
    head: chain[chain.length - 1]?.hash ?? GENESIS,
    startedAt: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
  };
}
