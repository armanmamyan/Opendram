import path from "node:path";
import { createWriteStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { evidenceLimit, type ObjectStore } from "./object-store.ts";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { readRecords, saveRecords, snapshot, withLedger } from "./ledger.ts";
import {
  audit,
  fail,
  RequestError,
  uuid,
  type Role,
  type Sql,
} from "./common.ts";

export async function cleanEvidence(sql: Sql, storage: ObjectStore) {
  if (storage.clearStaging) {
    const staged = await sql`select object_id from opendram.evidence
      where staging_expires_at <= now() and state in ('ready', 'staged')
      order by staging_expires_at limit 100`;
    for (const { object_id } of staged) {
      await storage.clearStaging(object_id);
      await sql`update opendram.evidence set staging_expires_at = null where object_id = ${object_id}`;
    }
  }
  const items = await sql`select object_id from opendram.evidence
    where (state = 'removed' ${storage.clearStaging ? sql`and (staging_expires_at is null or staging_expires_at <= now())` : sql``}) or (state = 'pending' and import_id is null
      and created_at < now() - interval '2 hours')
    order by created_at limit 100`;
  const objectIds = items.map((item) => item.object_id);
  if (!objectIds.length) return;
  await storage.remove(objectIds);
  await sql`delete from opendram.evidence where object_id in ${sql(objectIds)}`;
}

function recordId(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(value))
    fail(400, "INVALID_ID");
  return value;
}

export async function evidence(
  sql: Sql,
  actor: string,
  role: Role,
  body: Record<string, unknown>,
  workspace: { name: string; initialized: boolean },
  storage: ObjectStore,
) {
  if (!workspace.initialized) fail(409, "WORKSPACE_SETUP_REQUIRED");
  const subjectId = recordId(body.subjectId);
  if (body.action === "evidence.reserve") {
    const [subject] =
      await sql`select 1 from opendram.vault_records where name = ${`subjects/${subjectId}.md`}`;
    if (!subject) fail(404, "NOT_FOUND");
    const objectId = crypto.randomUUID();
    await sql`insert into opendram.evidence (object_id, subject_id, uploaded_by)
      values (${objectId}, ${subjectId}, ${actor})`;
    return { objectId };
  }
  if (body.action === "evidence.finish") {
    const objectId = uuid(body.objectId);
    const [entry] =
      await sql`select file_id, state from opendram.evidence where object_id = ${objectId}
      and subject_id = ${subjectId} and uploaded_by = ${actor}
      and created_at > now() - interval '1 hour'`;
    if (!entry || entry.state === "removed") fail(404, "FILE_NOT_FOUND");
    const records = await readRecords(sql);
    return withLedger(records, actor, workspace.name, async (engine) => {
      if (entry.state === "ready") {
        const files = await engine.call("subject.files.list", { subjectId });
        return (
          files.find((file) => file.id === entry.file_id) ??
          fail(404, "FILE_NOT_FOUND")
        );
      }
      const response = await storage.read(objectId, true);
      if (!response.ok || !response.body) fail(409, "UPLOAD_INCOMPLETE");
      const size = Number(response.headers.get("content-length"));
      if (size > evidenceLimit) fail(413, "FILE_TOO_LARGE");
      const source = path.join(engine.current!.paths.root, "upload");
      let length = 0;
      const limit = new Transform({
        transform(chunk: Buffer, _encoding, next) {
          length += chunk.length;
          next(
            length > evidenceLimit
              ? new RequestError(413, "FILE_TOO_LARGE")
              : null,
            chunk,
          );
        },
      });
      await pipeline(
        Readable.fromWeb(response.body as never),
        limit,
        createWriteStream(source),
      );
      const name =
        typeof body.name === "string"
          ? path.basename(body.name).slice(0, 180)
          : "attachment";
      // The temporary suffix is part of the engine's stored attachment name.
      const file = await engine.call("subject.attachFile", {
        subjectId,
        path: source,
        name,
        kind: typeof body.kind === "string" ? body.kind : undefined,
      });
      if (storage.publish) {
        if (body.sha256 !== file.sha256 || body.size !== file.size)
          fail(409, "EVIDENCE_HASH_MISMATCH");
        await storage.publish(objectId, await readFile(source));
      }
      await saveRecords(
        sql,
        records,
        await snapshot(engine.current!.paths.root),
      );
      await sql`update opendram.evidence set state = 'ready', file_id = ${file.id} where object_id = ${objectId}`;
      await sql`update opendram.workspace set revision = revision + 1`;
      return file;
    });
  }

  if (role === "operator") fail(403, "COMPLIANCE_REQUIRED");
  const fileId = recordId(body.fileId);
  const [entry] = await sql`select object_id, state from opendram.evidence
    where file_id = ${fileId} and subject_id = ${subjectId}`;
  if (!entry || entry.state !== "ready") fail(404, "FILE_NOT_FOUND");
  if (body.action === "evidence.locate") return { objectId: entry.object_id };
  if (body.action !== "evidence.remove") fail(400, "UNKNOWN_ACTION");

  const records = await readRecords(sql);
  await withLedger(records, actor, workspace.name, async (engine) => {
    await engine.call("subject.files.remove", { subjectId, fileId });
    await saveRecords(sql, records, await snapshot(engine.current!.paths.root));
  });
  // Hiding the object is transactional. The storage object can be removed separately.
  await sql`update opendram.evidence set state = 'removed' where object_id = ${entry.object_id}`;
  await sql`update opendram.workspace set revision = revision + 1`;
  await audit(sql, "evidence.removed", actor, entry.object_id);
  return { removed: true };
}
