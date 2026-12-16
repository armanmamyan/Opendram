import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import {
  Engine,
  isKnownOp,
} from "../../packages/engine/src/protocol/engine.ts";
import {
  INTERNAL_OPS,
  MUTATING_OPS,
  ROLE_STAMPED_OPS,
} from "../../packages/engine/src/protocol/ops.ts";
import type { OpName } from "../../packages/engine/src/protocol/ops.ts";
import {
  isVaultRecord,
  type VaultRecord,
} from "../../src/shared/workspace-records.ts";
import { digest, fail, uuid, type Role, type Sql } from "./common.ts";

const ownerOps = new Set([
  "org.update",
  "pack.set",
  "pack.override",
  "pack.customize",
  "kyc.config.setDefault",
  "subject.delete",
  "subject.files.remove",
  "rates.record",
  "rates.remove",
]);
const complianceOps = new Set([
  "applicant.override",
  "kyt.record",
  "riskForm.save",
  "riskForm.setActive",
  "risk.apply",
  "tx.adjust",
  "tx.void",
  "audit.list",
]);
const blockedOps = new Set([
  "vault.create",
  "vault.open",
  "vault.close",
  "vault.recent",
  "interest.upgrade.set",
  "seed.install",
  "seed.remove",
  "subject.attachFile",
  "subject.files.path",
  "subject.files.remove",
  "export.xlsx",
  "export.pdf",
  "export.md",
  "export.dossierPdf",
  "proposal.list",
  "proposal.apply",
  "proposal.dismiss",
  "sync.status",
  "sync.push",
  "sync.pull",
]);

export async function readRecords(sql: Sql): Promise<VaultRecord[]> {
  return await sql<
    VaultRecord[]
  >`select name, content from opendram.vault_records order by name`;
}

export async function saveRecords(
  sql: Sql,
  before: VaultRecord[],
  after: VaultRecord[],
) {
  const previous = new Map(before.map(({ name, content }) => [name, content]));
  const changed = after.filter(({ name, content }) => {
    const different = previous.get(name) !== content;
    previous.delete(name);
    return different;
  });
  if (previous.size)
    await sql`delete from opendram.vault_records where name in ${sql([...previous.keys()])}`;
  if (changed.length)
    await sql`insert into opendram.vault_records ${sql(changed, "name", "content")}
      on conflict (name) do update set content = excluded.content`;
}

export async function snapshot(
  root: string,
  directory = "",
): Promise<VaultRecord[]> {
  const records: VaultRecord[] = [];
  for (const entry of await readdir(path.join(root, directory), {
    withFileTypes: true,
  })) {
    const name = directory ? `${directory}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (
        /^(config|subjects|wallets|cases|transactions|orders|links|kyc|kyt|risk|rates|audit)(\/|$)/.test(
          name,
        )
      )
        records.push(...(await snapshot(root, name)));
    } else if (entry.isFile() && isVaultRecord(name)) {
      records.push({
        name,
        content: await readFile(path.join(root, name), "utf8"),
      });
    }
  }
  return records;
}

export async function withLedger<T>(
  records: VaultRecord[],
  actor: string,
  name: string,
  run: (engine: Engine) => Promise<T>,
): Promise<T> {
  const root = await mkdtemp(path.join(tmpdir(), "opendram-"));
  const folder = path.join(root, "workspace.opendram");
  const engine = new Engine({ actor });
  try {
    for (const record of records) {
      if (!isVaultRecord(record.name)) fail(500, "INVALID_STORED_RECORD");
      const target = path.join(folder, record.name);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, record.content);
    }
    const result = records.length
      ? await engine.invoke("vault.open", { path: folder })
      : await engine.invoke("vault.create", {
          name: "workspace",
          parentDir: root,
          displayName: name,
          locale: "en",
        });
    if (!result.ok) fail(409, result.code);
    if (!result.data.chainOk || !result.data.kycChainOk)
      fail(409, "WORKSPACE_CHAIN_BROKEN");
    return await run(engine);
  } finally {
    try {
      await engine.close();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
}

export async function initializeLedger(sql: Sql, actor: string, name: string) {
  await withLedger([], actor, name, async (engine) => {
    await saveRecords(sql, [], await snapshot(engine.current!.paths.root));
  });
  await sql`update opendram.workspace set initialized = true, revision = 1`;
}

export async function dispatchLedger(
  sql: Sql,
  actor: string,
  role: Role,
  body: Record<string, unknown>,
  workspace: {
    name: string;
    revision: string;
    initialized: boolean;
    id: string;
  },
) {
  const op = typeof body.op === "string" ? body.op : "";
  if (!isKnownOp(op) || blockedOps.has(op) || INTERNAL_OPS.has(op))
    fail(400, "UNKNOWN_WORKSPACE_OPERATION");
  if (ownerOps.has(op) && role !== "owner") fail(403, "OWNER_REQUIRED");
  if (complianceOps.has(op) && role === "operator")
    fail(403, "COMPLIANCE_REQUIRED");
  if (op === "applicant.manual" && role === "operator") {
    const input = body.payload as
      { kycStatus?: unknown; amlStatus?: unknown } | undefined;
    if (
      !input ||
      (input.kycStatus !== "pending" && input.kycStatus !== "need_docs") ||
      (input.amlStatus !== undefined && input.amlStatus !== "unknown")
    )
      fail(403, "COMPLIANCE_REQUIRED");
  }
  if (!workspace.initialized) fail(409, "WORKSPACE_SETUP_REQUIRED");
  const mutates = MUTATING_OPS.has(op);
  const requestId = mutates ? uuid(body.requestId) : null;
  const fingerprint = mutates
    ? await digest(JSON.stringify([op, body.payload]))
    : "";
  let revision = String(workspace.revision);
  if (requestId) {
    const [prior] =
      await sql`select actor, fingerprint, result from opendram.requests where request_id = ${requestId}`;
    if (prior) {
      if (prior.actor !== actor || prior.fingerprint !== fingerprint)
        fail(409, "REQUEST_REUSED");
      return { revision, result: prior.result };
    }
    if (body.revision !== revision) fail(409, "WORKSPACE_CHANGED");
  }
  const records = await readRecords(sql);
  const result = await withLedger(
    records,
    actor,
    workspace.name,
    async (engine) => {
      const payload = ROLE_STAMPED_OPS.has(op)
        ? {
            ...(typeof body.payload === "object" && body.payload
              ? body.payload
              : {}),
            actorRole: role,
          }
        : body.payload;
      if (
        op === "subject.upsert" ||
        op === "wallet.upsert" ||
        op === "case.upsert"
      ) {
        const kind = op.split(".")[0] as "subject" | "wallet" | "case";
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- op payloads are untyped here
        const edit = payload as Record<string, any> | undefined;
        const id = edit?.[kind]?.id;
        if (typeof id === "string" && edit?.expectedRevision !== undefined) {
          const state = engine.current!.state;
          const records =
            kind === "subject"
              ? state.subjects
              : kind === "wallet"
                ? state.wallets
                : state.cases;
          if (records.get(id)?.meta.rev !== edit.expectedRevision)
            fail(409, "WORKSPACE_CHANGED");
        }
      }
      const response = await engine.invoke(op as OpName, payload as never);
      if (!response.ok) {
        // Error details may contain internal paths or sensitive record content.
        return { ...response, detail: undefined };
      }
      if (mutates)
        await saveRecords(
          sql,
          records,
          await snapshot(engine.current!.paths.root),
        );
      if (op === "org.update") {
        const name = engine.current!.config.org.displayName;
        if (!name.trim() || name.length > 120) fail(400, "INVALID_NAME");
        await sql`update opendram.workspace set name = ${name}`;
      }
      if (op === "vault.stat" || op === "org.update") {
        return {
          ok: true,
          data: { ...engine.current!.stat(), path: "", hostedLinked: true },
        };
      }
      return response;
    },
  );
  if (requestId && result.ok) {
    const [next] =
      await sql`update opendram.workspace set revision = revision + 1 returning revision`;
    revision = String(next!.revision);
    await sql`insert into opendram.requests (request_id, actor, fingerprint, result)
      values (${requestId}, ${actor}, ${fingerprint}, ${sql.json(result as never)})`;
  }
  return { revision, result };
}
