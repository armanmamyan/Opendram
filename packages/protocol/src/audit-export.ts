import type { AuditEvent, ChainLink, VerificationReport } from "./audit-chain";

type ChainMap = Map<string, ChainLink>;

const COLUMNS = [
  "id",
  "timestamp",
  "actor",
  "action",
  "target",
  "scope",
  "severity",
  "channel",
  "ip",
  "detail",
  "entry_hash",
  "prev_hash",
] as const;

function row(e: AuditEvent, chain: ChainMap): string[] {
  const link = chain.get(e.id);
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
    link?.hash ?? "",
    link?.prevHash ?? "",
  ];
}

function escapeCsv(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(events: AuditEvent[], chain: ChainMap): string {
  return [
    COLUMNS.join(","),
    ...events.map((e) => row(e, chain).map(escapeCsv).join(",")),
  ].join("\n");
}

export function toJson(
  events: AuditEvent[],
  chain: ChainMap,
  source = "Audit ledger extract",
): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      count: events.length,
      source,
      entries: events.map((e) => {
        const link = chain.get(e.id);
        return {
          ...e,
          entryHash: link?.hash,
          prevHash: link?.prevHash,
          chainIndex: link?.index,
        };
      }),
    },
    null,
    2,
  );
}

function downloadFile(filename: string, contents: string, mime: string) {
  if (typeof document === "undefined") return;
  const blob = new Blob([contents], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportEvents(
  events: AuditEvent[],
  format: "csv" | "json",
  options: { chain: ChainMap; source?: string; prefix?: string },
) {
  const chain = options.chain;
  const prefix = options.prefix ?? "audit-extract";
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  if (format === "csv") {
    downloadFile(`${prefix}-${stamp}.csv`, toCsv(events, chain), "text/csv");
  } else {
    downloadFile(
      `${prefix}-${stamp}.json`,
      toJson(events, chain, options.source),
      "application/json",
    );
  }
}

const STATUS_LABEL: Record<string, string> = {
  pass: "PASS",
  fail: "FAIL (tampered)",
  broken: "BROKEN (invalid link)",
};

export function toReadableReport(
  report: VerificationReport,
  source = "Write-once audit ledger",
): string {
  const rule = "=".repeat(78);
  const thin = "-".repeat(78);
  const lines: string[] = [];

  lines.push(rule);
  lines.push("AUDIT CHAIN VERIFICATION REPORT");
  lines.push(source);
  lines.push(rule);
  lines.push("");
  lines.push(`Generated at      : ${report.startedAt}`);
  lines.push(`Verification time : ${report.durationMs} ms`);
  lines.push(
    `Algorithm         : FNV-1a over canonical payload + predecessor hash`,
  );
  lines.push(`Chain head        : ${report.head}`);
  lines.push("");
  lines.push(thin);
  lines.push("SUMMARY");
  lines.push(thin);
  lines.push(
    `Overall result    : ${report.ok ? "PASS — chain intact" : "FAIL — integrity compromised"}`,
  );
  lines.push(`Links checked     : ${report.results.length}`);
  lines.push(`Passed            : ${report.passed}`);
  lines.push(`Tampered entries  : ${report.failed}`);
  lines.push(`Broken links      : ${report.broken}`);
  lines.push("");

  if (!report.ok) {
    lines.push(thin);
    lines.push("FINDINGS");
    lines.push(thin);
    report.results
      .filter((r) => r.status !== "pass")
      .forEach((r) => {
        lines.push(
          `#${String(r.link.index + 1).padStart(3, "0")}  ${STATUS_LABEL[r.status]}`,
        );
        lines.push(
          `      Entry     : ${r.link.event.id} — ${r.link.event.action}`,
        );
        lines.push(`      Target    : ${r.link.event.target}`);
        lines.push(`      Timestamp : ${r.link.event.at}`);
        lines.push(`      Sealed    : ${r.storedHash}`);
        lines.push(`      Recomputed: ${r.recomputedHash}`);
        lines.push(`      Note      : ${r.note}`);
        lines.push("");
      });
  }

  lines.push(thin);
  lines.push("PER-ENTRY STATUS");
  lines.push(thin);
  lines.push(
    "  #   STATUS                 TIMESTAMP             ACTOR                 ACTION",
  );
  report.results.forEach((r) => {
    lines.push(
      [
        String(r.link.index + 1).padStart(3, " "),
        (STATUS_LABEL[r.status] ?? r.status).padEnd(22, " "),
        r.link.event.at.padEnd(21, " "),
        r.link.event.actor.slice(0, 20).padEnd(21, " "),
        r.link.event.action,
      ].join(" "),
    );
    lines.push(`      prev ${r.link.prevHash}  ->  entry ${r.storedHash}`);
  });

  lines.push("");
  lines.push(rule);
  lines.push(
    report.ok
      ? "Conclusion: every entry digest matches its seal and predecessor pointer."
      : "Conclusion: the ledger cannot be relied upon from the first failing entry onward.",
  );
  lines.push(
    "This report is read-only evidence; verification changed no ledger data.",
  );
  lines.push(rule);

  return lines.join("\n");
}

export function toVerificationJson(report: VerificationReport): string {
  return JSON.stringify(
    {
      startedAt: report.startedAt,
      ok: report.ok,
      head: report.head,
      passed: report.passed,
      failed: report.failed,
      broken: report.broken,
      durationMs: report.durationMs,
      links: report.results.map((r) => ({
        index: r.link.index,
        eventId: r.link.event.id,
        at: r.link.event.at,
        actor: r.link.event.actor,
        action: r.link.event.action,
        status: r.status,
        prevHash: r.link.prevHash,
        storedHash: r.storedHash,
        recomputedHash: r.recomputedHash,
        note: r.note,
      })),
    },
    null,
    2,
  );
}

export function exportVerificationReport(
  report: VerificationReport,
  format: "txt" | "json",
  options: { source?: string; prefix?: string } = {},
) {
  const stamp = report.startedAt.slice(0, 19).replace(/[:T]/g, "-");
  const prefix = options.prefix ?? "chain-verification";
  if (format === "txt") {
    downloadFile(
      `${prefix}-${stamp}.txt`,
      toReadableReport(report, options.source),
      "text/plain",
    );
  } else {
    downloadFile(
      `${prefix}-${stamp}.json`,
      toVerificationJson(report),
      "application/json",
    );
  }
}
