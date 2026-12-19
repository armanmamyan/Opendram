import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import fs, { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { supabaseBundles } from "../scripts/supabase-bundles.ts";
import { Duplex } from "node:stream";
import { mock, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import {
  initializeLedger,
  readOnlyRequest,
} from "../supabase/functions/ledger.ts";
import { lockWorkspace } from "../supabase/functions/common.ts";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
process.env.CASP_PACKS_DIR = fileURLToPath(
  new URL("../packages/engine/resources/packs", import.meta.url),
);
mock.module("electron", { namedExports: { app: {}, safeStorage: {} } });
const { workspaceAction } =
  await import("../supabase/functions/workspace-actions.ts");

async function workspaceDb(t) {
  const db = new PGlite();
  await db.waitReady;
  const baseline = await readFile(
    root + "supabase/migrations/202611090001_workspace.sql",
    "utf8",
  );
  // Stand in for the Supabase-managed schemas and extension.
  await db.exec(`
   create role anon;
   create role authenticated;
   create schema auth;
   create table auth.sessions(id uuid,user_id uuid,created_at timestamptz);
   create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
   create function auth.jwt() returns jsonb language sql as $$ select null::jsonb $$;
   create schema storage;
   create table storage.buckets(id text,name text,public boolean,file_size_limit bigint);
   create table storage.objects(bucket_id text,name text);
   create function storage.allow_any_operation(text[]) returns boolean language sql as $$ select false $$;
   create function storage.allow_only_operation(text) returns boolean language sql as $$ select false $$;
 `);
  await db.exec(
    baseline.slice(baseline.indexOf("create schema if not exists opendram")),
  );
  for (const file of (await fs.readdir(root + "supabase/migrations"))
    .filter((name) => name.endsWith(".sql") && !name.startsWith("202611090001"))
    .sort())
    await db.exec(await readFile(root + "supabase/migrations/" + file, "utf8"));
  // Route postgres.js through the in-memory Postgres wire protocol.
  const sql = postgres({
    user: "postgres",
    database: "postgres",
    max: 1,
    max_lifetime: 0,
    prepare: false,
    fetch_types: false,
    socket: () =>
      new Duplex({
        read() {},
        write(chunk, _, done) {
          db.execProtocolRaw(chunk).then((response) => {
            this.push(Buffer.from(response));
            done();
          }, done);
        },
      }),
  });
  t.after(async () => {
    await sql.end({ timeout: 0 });
    await db.close();
  });
  return sql;
}

test("shared workspace operations persist in PostgreSQL", async (t) => {
  const sql = await workspaceDb(t);
  const owner = {
    user_id: crypto.randomUUID(),
    role: "owner",
    email: "owner@example.com",
  };
  await sql`insert into opendram.workspace(name,seat_limit) values ('Աշխատանք', 2)`;
  await sql`insert into opendram.members(user_id,email,role) values (${owner.user_id},${owner.email},${owner.role})`;
  await sql.begin((tx) => initializeLedger(tx, owner.user_id, "Աշխատանք"));
  const run = (body, member = owner) =>
    sql.begin(async (tx) =>
      workspaceAction(
        tx,
        await lockWorkspace(tx, readOnlyRequest(body)),
        member,
        body,
        {},
      ),
    );
  const profile = await run({ action: "profile" });
  assert.equal(profile.revision, "1");
  const operator = { ...owner, role: "operator", user_id: crypto.randomUUID() };
  assert.equal((await run({ action: "roster" })).occupied, 1);
  await assert.rejects(run({ action: "roster" }, operator), {
    code: "OWNER_REQUIRED",
  });
  await assert.rejects(run({ action: "removeMember", id: owner.user_id }), {
    code: "LAST_OWNER",
  });
  await sql`insert into opendram.invites (id,user_id,email,role,claim_digest,expires_at)
 values (${crypto.randomUUID()},${operator.user_id},'test@example.com','operator','test',now()+interval '1 hour')`;
  const roster = await run({ action: "roster" });
  assert.equal(roster.occupied, 2);
  await assert.rejects(run({ action: "seatLimit", seatLimit: 1 }), {
    code: "SEATS_OCCUPIED",
  });
  await assert.rejects(
    run({ action: "invite", role: "operator", email: "extra@example.com" }),
    { code: "SEAT_LIMIT_REACHED" },
  );
  await run({ action: "cancelInvite", id: roster.invites[0].id });
  assert.equal((await run({ action: "roster" })).occupied, 1);
  const add = {
    action: "ledger",
    op: "case.upsert",
    requestId: crypto.randomUUID(),
    revision: "1",
    payload: { case: { title: "Ստուգում" } },
  };
  const first = await run(add);
  assert.equal(first.result.ok, true, JSON.stringify(first));
  assert.equal(first.revision, "2");
  const { id, rev } = first.result.data.meta;
  assert.equal((await run(add)).result.data.meta.id, id);
  await assert.rejects(
    run({ ...add, payload: { case: { title: "Different" } } }),
    { code: "REQUEST_REUSED" },
  );
  await assert.rejects(run({ ...add, requestId: crypto.randomUUID() }), {
    code: "WORKSPACE_CHANGED",
  });
  const edit = {
    ...add,
    revision: "2",
    requestId: crypto.randomUUID(),
    payload: {
      case: { id, title: "Ստուգում", body: "Առաջին նշումը" },
      expectedRevision: rev,
    },
  };
  const saved = await run(edit);
  assert.equal(saved.revision, "3");
  for (const expectedRevision of [rev, undefined]) {
    await assert.rejects(
      run({
        ...edit,
        requestId: crypto.randomUUID(),
        revision: "3",
        payload: { ...edit.payload, expectedRevision },
      }),
      { code: "WORKSPACE_CHANGED" },
    );
  }
  const get = { action: "ledger", op: "case.get", payload: { id } };
  assert.equal(
    (await run(get, operator)).result.data.body.trim(),
    "Առաջին նշումը",
  );
  await sql`insert into opendram.members(user_id,email,role) values (${operator.user_id},'operator@example.com','operator')`;
  const queue = () =>
    run({ action: "ledger", op: "order.queue", payload: {} }, operator);
  const { result: directory } = await queue();
  assert.equal(directory.data.me, operator.user_id);
  assert.equal(directory.data.operators.length, 2);
  assert.deepEqual(Object.keys(directory.data.operators[0]).sort(), [
    "id",
    "name",
  ]);
  // Operators render the customer instruction on the desktop from a snapshot
  // (without audit records); the server never renders it and the dossier
  // stays compliance-only.
  const instructionSnapshot = await run(
    { action: "snapshot", kind: "export.instructionPdf" },
    operator,
  );
  assert.ok(instructionSnapshot.records.some((r) => r.name === "vault.yaml"));
  assert.ok(
    !instructionSnapshot.records.some((r) => r.name.startsWith("audit/")),
  );
  await assert.rejects(
    run({ action: "snapshot", kind: "export.dossierPdf" }, operator),
    { code: "COMPLIANCE_REQUIRED" },
  );
  await assert.rejects(
    run(
      {
        action: "ledger",
        op: "export.instructionPdf",
        payload: { txId: "TX-1", language: "hy" },
      },
      operator,
    ),
    { code: "UNKNOWN_WORKSPACE_OPERATION" },
  );
  const mutate = (op, payload, revision) =>
    run(
      {
        action: "ledger",
        op,
        payload,
        revision,
        requestId: crypto.randomUUID(),
      },
      operator,
    );
  const customer = await mutate(
    "subject.upsert",
    {
      subject: {
        kind: "natural_person",
        displayName: "Customer",
        firstName: "Test",
        lastName: "Client",
      },
    },
    "3",
  );
  const order = await mutate(
    "order.create",
    {
      subjectId: customer.result.data.meta.id,
      qty: "1",
      asset: "BTC",
      side: "buy",
    },
    customer.revision,
  );
  const orderId = order.result.data.meta.id;
  const assignment = await mutate(
    "order.assign",
    { id: orderId, operatorId: owner.user_id },
    order.revision,
  );
  assert.equal((await queue()).result.data.rows[0].operatorId, owner.user_id);
  await assert.rejects(
    mutate(
      "order.assign",
      { id: orderId, operatorId: crypto.randomUUID() },
      assignment.revision,
    ),
    { code: "MEMBER_NOT_FOUND" },
  );
  // A deal's Operator is a member picked by id; the name comes from the
  // members table, never from the client.
  const dealDraft = (operatorId) => ({
    tx: {
      bookedAt: "2026-01-15T10:00:00+04:00",
      deal: {
        version: 1,
        type: "buy",
        valuationCcy: "AMD",
        operator: { id: operatorId, name: "Someone else" },
      },
    },
  });
  await assert.rejects(
    mutate(
      "tx.draft.save",
      dealDraft(crypto.randomUUID()),
      (await run({ action: "profile" })).revision,
    ),
    { code: "MEMBER_NOT_FOUND" },
  );
  const picked = await mutate(
    "tx.draft.save",
    dealDraft(owner.user_id),
    (await run({ action: "profile" })).revision,
  );
  assert.deepEqual(picked.result.data.deal.operator, {
    id: owner.user_id,
    name: "owner@example.com",
  });
  await run({ action: "removeMember", id: operator.user_id });
  await assert.rejects(
    run({
      action: "ledger",
      op: "order.assign",
      payload: { id: orderId, operatorId: operator.user_id },
      requestId: crypto.randomUUID(),
      revision: (await run({ action: "profile" })).revision,
    }),
    { code: "MEMBER_NOT_FOUND" },
  );
  const { records } = await run({ action: "backup" });
  assert.ok(!records.some((r) => r.name === "subjects/AGENTS.md"));
  const manifest = createHash("sha256")
    .update(
      JSON.stringify(
        records
          .map((r) => [r.name, r.content])
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      ),
    )
    .digest("hex");
  const begin = { action: "import.begin", manifest, count: records.length };
  await assert.rejects(run(begin), { code: "IMPORT_REQUIRES_EMPTY_WORKSPACE" });
  await sql`delete from opendram.vault_records`;
  await assert.rejects(run(get), { code: "INVALID_STORED_RECORD" });
  // Simulate a second, newly initialized workspace.
  await sql`truncate opendram.requests,opendram.workspace`;
  await sql`insert into opendram.workspace(name,seat_limit) values ('Backup', 2)`;
  await sql.begin((tx) => initializeLedger(tx, owner.user_id, "Backup"));
  const upload = await run(begin);
  await assert.rejects(run({ action: "import.finish", id: upload.id }), {
    code: "IMPORT_INCOMPLETE",
  });
  await run({ action: "import.records", id: upload.id, records });
  assert.equal(
    (await run({ action: "import.finish", id: upload.id })).complete,
    true,
  );
  assert.equal((await run(begin)).complete, true);
  assert.equal((await run(get)).result.data.body.trim(), "Առաջին նշումը");
});

test("bundled Edge Function claims, retries and reopens a ledger without host access", async (t) => {
  const sql = await workspaceDb(t);
  const user = crypto.randomUUID(),
    session = crypto.randomUUID(),
    id = crypto.randomUUID();
  const claim = "c".repeat(64);
  const digest = createHash("sha256").update(claim).digest("hex");
  await sql`insert into opendram.workspace(name,seat_limit) values ('Test', 2)`;
  await sql`insert into auth.sessions values (${session},${user},clock_timestamp())`;
  await sql`insert into opendram.invites(id,user_id,email,role,claim_digest,expires_at)
    values (${id},${user},'owner@example.test','owner',${digest},now()+interval '1 hour')`;

  const directory = await mkdtemp(path.join(tmpdir(), "opendram-edge-test-"));
  const entry = path.join(directory, "workspace.mjs");
  const env = {
    SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}',
    SUPABASE_URL: "https://example.test",
  };
  let handle;
  // Supply the Deno host and route its npm:postgres import to the test database.
  globalThis.Deno = {
    env: { get: (key) => env[key] },
    serve: (handler) => {
      handle = handler;
    },
  };
  globalThis.testPostgres = () => sql;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (
        specifier === "node:os" &&
        context.parentURL?.endsWith("/workspace.mjs")
      )
        return {
          url:
            "data:text/javascript," +
            encodeURIComponent(`
            export { tmpdir } from "node:os";
            export function hostname() { throw new Error("hostname denied"); }
          `),
          shortCircuit: true,
        };
      if (specifier.startsWith("npm:postgres@"))
        return {
          url: "data:text/javascript,export default globalThis.testPostgres",
          shortCircuit: true,
        };
      return next(specifier, context);
    },
  });
  const previous = process.env.CASP_PACKS_DIR;
  t.after(async () => {
    hooks.deregister();
    delete globalThis.Deno;
    delete globalThis.testPostgres;
    process.env.CASP_PACKS_DIR = previous;
    await rm(directory, { recursive: true, force: true });
  });
  t.mock.method(globalThis, "fetch", async () => Response.json({ id: user }));
  const plugin = supabaseBundles(root);
  const source = await plugin.load.call(
    { addWatchFile() {} },
    path.join(root, "supabase/functions/workspace.ts?supabase-function"),
  );
  await writeFile(
    entry,
    JSON.parse(source.slice("export default ".length, -1)),
  );
  await import(entry);
  process.env.CASP_PACKS_DIR = path.join(directory, "missing");
  const jwt =
    "header." +
    Buffer.from(JSON.stringify({ session_id: session })).toString("base64url") +
    ".signature";
  const request = (body) =>
    handle(
      new Request("https://example.test/functions/v1/opendram-workspace-v1", {
        method: "POST",
        headers: { authorization: "Bearer " + jwt },
        body: JSON.stringify(body),
      }),
    );
  // A failed first write must roll back membership and leave the same claim
  // usable. Neither the HTTP response nor the logs should leak the exception.
  const errors = t.mock.method(console, "error", () => {});
  const warnings = t.mock.method(console, "warn", () => {});
  const write = t.mock.method(fs, "writeFile", async () => {
    throw new Error("EACCES: private path " + claim);
  });
  const failed = await request({ action: "claim", id, claim });
  write.mock.restore();
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), {
    ok: false,
    code: "WORKSPACE_INITIALIZATION_FAILED",
  });
  assert.deepEqual(errors.mock.calls[0].arguments[1], {
    operation: "vault.create",
    reason: "EACCES",
  });
  assert.deepEqual(warnings.mock.calls[0].arguments[1], {
    status: 500,
    code: "WORKSPACE_INITIALIZATION_FAILED",
  });
  assert.equal((await sql`select * from opendram.members`).length, 0);
  assert.equal(
    (await sql`select accepted_session from opendram.invites`)[0]
      .accepted_session,
    null,
  );
  t.mock.method(fs, "rename", async () => {
    throw new Error("rename unavailable");
  });
  for (const action of ["claim", "claim", "profile"]) {
    const response = await request({ action, id, claim });
    const result = await response.json();
    assert.equal(response.status, 200, result.code);
    assert.equal(result.data.role, "owner");
    assert.equal(result.data.initialized, true);
    assert.equal(result.data.revision, "1");
  }
  const stat = await request({ action: "ledger", op: "vault.stat" });
  assert.equal(stat.status, 200);
  assert.equal((await stat.json()).data.result.data.displayName, "Test");
  const saved = await request({
    action: "ledger",
    op: "case.upsert",
    revision: "1",
    requestId: crypto.randomUUID(),
    payload: { case: { title: "First case" } },
  });
  assert.equal(saved.status, 200);
  const caseId = (await saved.json()).data.result.data.meta.id;
  const reopened = await request({
    action: "ledger",
    op: "case.get",
    payload: { id: caseId },
  });
  assert.equal(
    (await reopened.json()).data.result.data.meta.title,
    "First case",
  );
  const [row] =
    await sql`select count(*)::int as count from opendram.activity where action='member.joined'`;
  assert.equal(row.count, 1);
});

test("evidence storage is capped, upload-only and not an RPC", async (t) => {
  const sql = await workspaceDb(t);
  const [bucket] =
    await sql`select file_size_limit::int as limit from storage.buckets where id = 'opendram-evidence'`;
  assert.equal(bucket.limit, 50 * 1024 * 1024);
  const [insert] = await sql`select pg_get_expr(polwithcheck, polrelid) as check
    from pg_policy where polname = 'opendram_evidence_insert'`;
  assert.match(insert.check, /allow_only_operation\('storage\.object\.upload'/);
  assert.match(insert.check, /opendram_policy\.evidence_allowed/);
  const [read] = await sql`select pg_get_expr(polqual, polrelid) as using
    from pg_policy where polname = 'opendram_evidence_read'`;
  assert.match(read.using, /opendram_policy\.evidence_allowed/);
  const exposed = await sql`select p.proname from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'opendram%'`;
  assert.equal(exposed.length, 0);
  const [access] = await sql`select
    has_function_privilege('authenticated', 'opendram_policy.evidence_allowed(text, text)', 'execute') as member,
    has_function_privilege('anon', 'opendram_policy.evidence_allowed(text, text)', 'execute') as anon,
    has_schema_privilege('anon', 'opendram_policy', 'usage') as anon_schema`;
  assert.deepEqual(
    { ...access },
    { member: true, anon: false, anon_schema: false },
  );
});
