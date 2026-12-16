import path from "node:path";
import { EngineError } from "../protocol/errors.ts";
import {
  PROPOSAL_KINDS,
  proposalSchema,
  type Proposal,
  type ProposalKind,
  type ProposalListItem,
} from "../schema/proposal.ts";
import { ensureDir, exists, fs, listFiles, readText } from "./fs.ts";
import type { Vault } from "./vault.ts";

/** Reject path traversal; proposals live as `*.json` in the proposals root. */
export function proposalBasename(file: string): string {
  const base = path.basename(file);
  if (base !== file || base.includes("\0") || !base.endsWith(".json")) {
    throw new EngineError("VALIDATION", { field: "file", detail: file });
  }
  return base;
}

export async function listProposals(vault: Vault): Promise<ProposalListItem[]> {
  const files = await listFiles(vault.paths.proposalsDir, ".json");
  const items: ProposalListItem[] = [];
  for (const abs of files) {
    const file = path.basename(abs);
    try {
      const parsed = proposalSchema.parse(JSON.parse(await readText(abs)));
      items.push({
        file,
        kind: parsed.kind,
        note: parsed.note ?? null,
        valid: true,
        error: null,
      });
    } catch (err) {
      items.push({
        file,
        kind: null,
        note: null,
        valid: false,
        error: "VALIDATION",
      });
    }
  }
  items.sort((a, b) => a.file.localeCompare(b.file));
  return items;
}

export async function readProposal(
  vault: Vault,
  file: string,
): Promise<{ proposal: Proposal; abs: string }> {
  const base = proposalBasename(file);
  const abs = path.join(vault.paths.proposalsDir, base);
  let text: string;
  try {
    text = await readText(abs);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT")
      throw new EngineError("NOT_FOUND", { field: "file", detail: base });
    throw err;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new EngineError("VALIDATION", {
      field: "file",
      detail: `${base}: not valid JSON`,
    });
  }
  const parsed = proposalSchema.safeParse(json);
  if (!parsed.success) {
    throw new EngineError("VALIDATION", {
      field: parsed.error.issues[0]?.path.join(".") || "file",
      detail: `${base}: ${parsed.error.issues[0]?.message ?? "invalid proposal"}`,
    });
  }
  return { proposal: parsed.data, abs };
}

/**
 * Agents often send the record fields at the top level of `payload`. Engine
 * ops wrap them (`{ subject }`, `{ wallet }`, …). Accept both.
 */
export function wrapProposalPayload(
  kind: ProposalKind,
  payload: unknown,
): unknown {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    throw new EngineError("VALIDATION", { field: "payload" });
  const p = payload as Record<string, unknown>;
  switch (kind) {
    case "subject.upsert":
      return { subject: "subject" in p ? p.subject : p };
    case "wallet.upsert":
      return { wallet: "wallet" in p ? p.wallet : p };
    case "case.upsert":
      return { case: "case" in p ? p.case : p };
    case "tx.draft.save":
      return { tx: "tx" in p ? p.tx : p };
    default:
      return p;
  }
}

export async function archiveProposal(
  vault: Vault,
  file: string,
  dest: "applied" | "dismissed",
): Promise<void> {
  const base = proposalBasename(file);
  const abs = path.join(vault.paths.proposalsDir, base);
  const dir =
    dest === "applied"
      ? vault.paths.proposalsAppliedDir
      : vault.paths.proposalsDismissedDir;
  await ensureDir(dir);
  let target = path.join(dir, base);
  if (await exists(target)) {
    const stamp = new Date().toISOString().replaceAll(":", "").slice(0, 15);
    target = path.join(dir, `${stamp}-${base}`);
  }
  await fs.rename(abs, target);
}

export function proposalsReadmeMd(): string {
  return `# Proposals

Drop a \`.json\` file here. The operator applies it in the app:
**Help → Use with AI tools**.

See \`../AGENTS.md\` for the shape. Allowed \`kind\` values:

${PROPOSAL_KINDS.map((k) => `- \`${k}\``).join("\n")}

Applied files move to \`applied/\`. Dismissed files move to \`dismissed/\`.
`;
}
