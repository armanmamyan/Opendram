import { createHash } from "node:crypto";
import { parse, stringify } from "yaml";
import { fileEntrySchema } from "../../packages/engine/src/schema/index.ts";
import {
  isVaultRecord,
  type VaultRecord,
} from "../../src/shared/workspace-records.ts";
import { audit, fail, uuid, type Sql } from "./common.ts";
import { evidenceLimit, type ObjectStore } from "./object-store.ts";
import { readRecords, saveRecords, snapshot, withLedger } from "./ledger.ts";

async function validateObject(
  storage: ObjectStore,
  objectId: string,
  expected: { sha256: string; size: number },
) {
  const response = await storage.read(objectId, true);
  if (!response.ok || !response.body) fail(409, "UPLOAD_INCOMPLETE");
  const hash = createHash("sha256");
  let size = 0;
  const chunks: Uint8Array[] = [];
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > expected.size || size > evidenceLimit)
      fail(409, "EVIDENCE_HASH_MISMATCH");
    hash.update(chunk);
    if (storage.publish) chunks.push(chunk);
  }
  if (size !== expected.size || hash.digest("hex") !== expected.sha256)
    fail(409, "EVIDENCE_HASH_MISMATCH");
  if (storage.publish)
    await storage.publish(objectId, Buffer.concat(chunks, size));
}

function fileManifest(records: VaultRecord[]) {
  return records
    .filter(({ name }) => /^subjects\/[\w-]+\/files\.json$/.test(name))
    .flatMap(({ name, content }) => {
      const subjectId = name.split("/")[1]!;
      const files = JSON.parse(content);
      if (!Array.isArray(files)) fail(400, "INVALID_FILE_MANIFEST");
      return files.map((entry) => ({
        subjectId,
        ...fileEntrySchema.parse(entry),
      }));
    });
}

export async function transfer(
  sql: Sql,
  actor: string,
  body: Record<string, unknown>,
  workspace: { name: string; revision: string },
  storage: ObjectStore,
) {
  if (body.action === "backup") {
    const files =
      await sql`select subject_id as "subjectId", file_id as "fileId"
      from opendram.evidence where state = 'ready' order by subject_id, file_id`;
    return {
      revision: String(workspace.revision),
      records: await readRecords(sql),
      files,
    };
  }
  if (body.action === "import.begin") {
    const manifest = typeof body.manifest === "string" ? body.manifest : "";
    const count = Number(body.count);
    if (
      !/^[a-f0-9]{64}$/.test(manifest) ||
      !Number.isSafeInteger(count) ||
      count < 1
    )
      fail(400, "INVALID_IMPORT");
    const [prior] =
      await sql`select id, state from opendram.imports where manifest = ${manifest}`;
    if (prior?.state === "complete") return { id: prior.id, complete: true };
    if (String(workspace.revision) !== "1")
      fail(409, "IMPORT_REQUIRES_EMPTY_WORKSPACE");
    if (prior) return { id: prior.id, complete: false };
    const [staged] =
      await sql`select id from opendram.imports where state = 'staged' limit 1`;
    if (staged) fail(409, "IMPORT_ALREADY_IN_PROGRESS");
    const [next] =
      await sql`insert into opendram.imports (manifest, expected_count)
      values (${manifest}, ${count}) returning id`;
    return { id: next!.id, complete: false };
  }
  if (body.action === "import.cancel") {
    const pending =
      await sql`select id from opendram.imports where state = 'staged'`;
    for (const row of pending) {
      if (storage.clearStaging) {
        await sql`update opendram.evidence set state = 'removed', import_id = null
          where import_id = ${row.id}`;
        await sql`delete from opendram.imports where id = ${row.id}`;
        continue;
      }
      const objects =
        await sql`delete from opendram.evidence where import_id = ${row.id} returning object_id`;
      for (let offset = 0; offset < objects.length; offset += 100)
        await storage.remove(
          objects.slice(offset, offset + 100).map((item) => item.object_id),
        );
      await sql`delete from opendram.imports where id = ${row.id}`;
    }
    return null;
  }

  const id = uuid(body.id);
  const [staged] = await sql`select * from opendram.imports where id = ${id}`;
  if (!staged) fail(404, "IMPORT_NOT_FOUND");
  if (staged.state === "complete") return { complete: true };
  if (String(workspace.revision) !== "1")
    fail(409, "IMPORT_REQUIRES_EMPTY_WORKSPACE");
  if (body.action === "import.records") {
    if (!Array.isArray(body.records) || body.records.length > 100)
      fail(400, "INVALID_IMPORT");
    const records = body.records.map((record) => {
      if (
        !record ||
        typeof record.name !== "string" ||
        !isVaultRecord(record.name) ||
        typeof record.content !== "string" ||
        record.content.length > 8_000_000
      )
        fail(400, "INVALID_STORED_RECORD");
      return { import_id: id, name: record.name, content: record.content };
    });
    if (records.length)
      await sql`insert into opendram.import_records ${sql(records, "import_id", "name", "content")}
      on conflict (import_id, name) do update set content = excluded.content`;
    return null;
  }
  if (body.action === "import.reserve" || body.action === "import.file") {
    if (
      typeof body.subjectId !== "string" ||
      !/^[\w-]+$/.test(body.subjectId) ||
      typeof body.fileId !== "string" ||
      !/^[\w-]+$/.test(body.fileId)
    )
      fail(400, "INVALID_ID");
    const [manifest] = await sql<
      VaultRecord[]
    >`select name, content from opendram.import_records
      where import_id = ${id} and name = ${`subjects/${body.subjectId}/files.json`}`;
    const file =
      manifest &&
      fileManifest([manifest]).find((entry) => entry.id === body.fileId);
    if (!file) fail(404, "FILE_NOT_FOUND");
    const [entry] =
      await sql`select * from opendram.evidence where import_id = ${id} and file_id = ${file.id}`;
    if (entry?.state === "staged")
      return { objectId: entry.object_id, complete: true };
    if (body.action === "import.reserve") {
      if (entry) {
        await sql`update opendram.evidence set uploaded_by = ${actor}, created_at = now() where object_id = ${entry.object_id}`;
        return { objectId: entry.object_id, complete: false };
      }
      const objectId = crypto.randomUUID();
      await sql`insert into opendram.evidence (object_id, subject_id, file_id, uploaded_by, import_id)
        values (${objectId}, ${file.subjectId}, ${file.id}, ${actor}, ${id})`;
      return { objectId, complete: false };
    }
    if (!entry || entry.uploaded_by !== actor) fail(409, "UPLOAD_INCOMPLETE");
    await validateObject(storage, entry.object_id, file);
    await sql`update opendram.evidence set state = 'staged' where object_id = ${entry.object_id}`;
    return { objectId: entry.object_id, complete: true };
  }
  if (body.action !== "import.finish") fail(400, "UNKNOWN_ACTION");
  const records = await sql<
    VaultRecord[]
  >`select name, content from opendram.import_records where import_id = ${id} order by name`;
  if (records.length !== staged.expected_count) fail(409, "IMPORT_INCOMPLETE");
  const actualManifest = createHash("sha256")
    .update(
      JSON.stringify(
        records
          .slice()
          .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
          .map(({ name, content }) => [name, content]),
      ),
    )
    .digest("hex");
  if (actualManifest !== staged.manifest) fail(409, "IMPORT_MANIFEST_MISMATCH");
  const config = records.find((record) => record.name === "vault.yaml");
  if (!config) fail(400, "INVALID_IMPORT");
  const parsed = parse(config.content);
  parsed.seed = { installed: false, removable: true };
  parsed.hosted = { linked: false, orgId: null };
  config.content = stringify(parsed);
  const kyc = records.find((record) => record.name === "config/kyc.yaml");
  if (kyc) {
    const settings = parse(kyc.content);
    if (settings?.sumsub) settings.sumsub.status = "disabled";
    kyc.content = stringify(settings);
  }

  const expected = fileManifest(records);
  const uploaded = await sql`select file_id, subject_id from opendram.evidence
    where import_id = ${id} and state = 'staged'`;
  if (
    uploaded.length !== expected.length ||
    expected.some(
      (file) =>
        !uploaded.some(
          (item) =>
            item.file_id === file.id && item.subject_id === file.subjectId,
        ),
    )
  )
    fail(409, "IMPORT_INCOMPLETE");
  await withLedger(records, actor, workspace.name, async (engine) => {
    const risk = await engine.call("risk.chain.verify", undefined);
    const kyt = await engine.call("kyt.chain.verify", undefined);
    if (!risk.ok || !kyt.ok) fail(409, "WORKSPACE_CHAIN_BROKEN");
    const state = engine.current!.state;
    for (const file of expected) {
      if (!state.subjects.has(file.subjectId))
        fail(409, "IMPORT_HAS_UNRESOLVED_RECORDS");
    }
    if (
      [...state.subjectWallets.values()].some(
        (link) =>
          !state.subjects.has(link.subjectId) ||
          !state.wallets.has(link.walletId),
      )
    )
      fail(409, "IMPORT_HAS_UNRESOLVED_RECORDS");
    if (
      [...state.subjectTxs.values()].some(
        (link) =>
          !state.subjects.has(link.subjectId) || !state.txs.has(link.txId),
      )
    )
      fail(409, "IMPORT_HAS_UNRESOLVED_RECORDS");
    if (
      [...state.walletTxs.values()].some(
        (link) =>
          !state.wallets.has(link.walletId) || !state.txs.has(link.txId),
      )
    )
      fail(409, "IMPORT_HAS_UNRESOLVED_RECORDS");
    await engine.current!.audit(
      "workspace.imported",
      "vault",
      engine.current!.config.vaultId,
      {},
    );
    await saveRecords(
      sql,
      await readRecords(sql),
      await snapshot(engine.current!.paths.root),
    );
  });
  await sql`update opendram.evidence set state = 'ready' where import_id = ${id} and state = 'staged'`;
  await sql`update opendram.imports set state = 'complete' where id = ${id}`;
  await sql`delete from opendram.import_records where import_id = ${id}`;
  await sql`update opendram.workspace set revision = revision + 1`;
  await audit(sql, "workspace.imported", actor, id);
  return { complete: true };
}
