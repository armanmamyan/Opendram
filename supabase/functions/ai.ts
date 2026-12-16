import { proposalSchema } from "../../packages/engine/src/schema/proposal.ts";
import { wrapProposalPayload } from "../../packages/engine/src/vault/proposals.ts";
import { parseFrontmatter } from "../../packages/engine/src/vault/frontmatter.ts";
import { readRecords, saveRecords, snapshot, withLedger } from "./ledger.ts";
import { audit, fail, type Sql } from "./common.ts";

const selection = /^(subjects|wallets|cases)\/[\w-]+\.md$/;

export async function ai(
  sql: Sql,
  actor: string,
  body: Record<string, unknown>,
  workspace: { revision: string; name: string; initialized: boolean },
) {
  if (!workspace.initialized) fail(409, "WORKSPACE_SETUP_REQUIRED");
  const records = await readRecords(sql);
  if (body.action === "ai.snapshot") {
    if (
      !Array.isArray(body.selection) ||
      body.selection.length > 100 ||
      body.selection.some(
        (item) => typeof item !== "string" || !selection.test(item),
      )
    )
      fail(400, "INVALID_AI_SELECTION");
    const selected = new Set(body.selection);
    return {
      records: records.filter(
        ({ name }) =>
          name === "vault.yaml" ||
          (name.startsWith("config/") && name !== "config/kyc.yaml") ||
          selected.has(name),
      ),
      revision: String(workspace.revision),
    };
  }
  if (body.action !== "ai.apply") fail(400, "UNKNOWN_ACTION");
  if (body.revision !== String(workspace.revision))
    fail(409, "WORKSPACE_CHANGED");
  if (
    !Array.isArray(body.narratives) ||
    !Array.isArray(body.proposals) ||
    body.narratives.length + body.proposals.length > 100
  )
    fail(400, "INVALID_PROPOSAL");
  const narratives = body.narratives;
  const proposals = body.proposals.map((proposal) => {
    const validated = proposalSchema.safeParse(proposal);
    if (!validated.success) fail(400, "INVALID_PROPOSAL");
    return validated.data;
  });
  return withLedger(records, actor, workspace.name, async (engine) => {
    for (const narrative of narratives) {
      if (
        !narrative ||
        typeof narrative.name !== "string" ||
        !selection.test(narrative.name) ||
        typeof narrative.body !== "string" ||
        narrative.body.length > 250_000
      )
        fail(400, "INVALID_PROPOSAL");
      const current = records.find(({ name }) => name === narrative.name);
      if (!current || current.content !== narrative.before)
        fail(409, "WORKSPACE_CHANGED");
      const { data } = parseFrontmatter(current.content);
      const directory = narrative.name.split("/")[0];
      const fields = { ...data, body: narrative.body };
      if (directory === "subjects")
        await engine.call("subject.upsert", { subject: fields });
      else if (directory === "wallets")
        await engine.call("wallet.upsert", { wallet: fields });
      else await engine.call("case.upsert", { case: fields });
    }
    for (const proposal of proposals)
      await engine.call(
        proposal.kind,
        wrapProposalPayload(proposal.kind, proposal.payload) as never,
      );
    await saveRecords(sql, records, await snapshot(engine.current!.paths.root));
    await sql`update opendram.workspace set revision = revision + 1`;
    await audit(sql, "workspace.ai_applied", actor, null);
    return { applied: narratives.length + proposals.length };
  });
}
