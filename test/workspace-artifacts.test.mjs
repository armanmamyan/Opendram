import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mock, test } from "node:test";

// Connected-workspace export of the customer instruction: the desktop renders
// it from the authorised snapshot with an in-process engine standing in for
// the utility process, and records `document.exported` on the server.
process.env.CASP_PACKS_DIR = fileURLToPath(
  new URL("../packages/engine/resources/packs", import.meta.url),
);
mock.module("electron", {
  namedExports: { app: {}, safeStorage: {}, utilityProcess: {} },
});
const { Engine } = await import("../packages/engine/src/protocol/engine.ts");
class InProcessEngineHost {
  engine = new Engine({ actor: "desktop" });
  invoke(op, payload) {
    return this.engine.invoke(op, payload);
  }
  async stop() {
    await this.engine.close();
  }
}
mock.module("../src/main/engine-host.ts", {
  namedExports: { EngineHost: InProcessEngineHost },
});
const { WorkspaceArtifacts } =
  await import("../src/main/workspace/artifacts.ts");
const { snapshot } = await import("../supabase/functions/ledger.ts");
const fixtures =
  await import("../packages/engine/test/instruction-fixtures.ts");

async function postedWorkspace(t) {
  const dir = await mkdtemp(path.join(tmpdir(), "opendram-artifacts-"));
  const engine = new Engine({ actor: "owner" });
  t.after(async () => {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  });
  const created = await engine.invoke("vault.create", {
    parentDir: dir,
    name: "Shared",
    displayName: "Shared Desk",
    locale: "en",
  });
  assert.equal(created.ok, true);
  const parties = await fixtures.instructionParties(engine);
  const tx = await fixtures.postDeal(
    engine,
    parties,
    fixtures.buyDeal(parties),
  );
  const draft = await engine.invoke("tx.draft.save", {
    tx: {
      bookedAt: fixtures.BOOKED,
      primarySubjectId: parties.person.meta.id,
      deal: fixtures.buyDeal(parties),
    },
  });
  // Operators get the snapshot without audit records, like the server sends it.
  const records = (await snapshot(created.data.path)).filter(
    ({ name }) => !name.startsWith("audit/"),
  );
  return { tx, draftId: draft.data.id, records };
}

function fakeManager(records, invoke) {
  const calls = [];
  return {
    calls,
    async api(body) {
      if (body.action === "snapshot") {
        assert.equal(body.kind, "export.instructionPdf");
        return { records, revision: "7" };
      }
      if (body.action === "profile") return { role: "operator" };
      throw new Error(`unexpected ${body.action}`);
    },
    async invoke(op, payload) {
      calls.push([op, payload]);
      return invoke(op, payload);
    },
  };
}

test("connected instruction export renders locally for an operator and records the event once", async (t) => {
  const { tx, draftId, records } = await postedWorkspace(t);
  const manager = fakeManager(records, async () => ({ ok: true, data: {} }));
  const artifacts = new WorkspaceArtifacts(manager);
  t.after(() => artifacts.clear());

  const names = [];
  const result = await artifacts.report(
    "export.instructionPdf",
    // A renderer cannot switch the server-side recording off or inject fields.
    { txId: tx.id, language: "en", recordEvent: true, actorRole: "owner" },
    async (name) => {
      names.push(name);
      return undefined;
    },
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.data.txId, tx.id);
  assert.equal(result.data.language, "en");
  assert.equal(result.data.recorded, true);
  assert.deepEqual(names, [`instruction-${tx.localNo}-en.pdf`]);
  assert.ok(existsSync(result.data.path));
  // Operators may open the instruction (unlike the dossier).
  assert.equal(await artifacts.allowedPath(result.data.path), result.data.path);
  assert.deepEqual(manager.calls, [
    ["tx.document.exported", { txId: tx.id, language: "en" }],
  ]);

  // Armenian is the default; a refused draft records nothing.
  const hy = await artifacts.report(
    "export.instructionPdf",
    { txId: tx.id },
    async () => undefined,
  );
  assert.equal(hy.data.language, "hy");
  const refused = await artifacts.report(
    "export.instructionPdf",
    { txId: draftId, language: "hy" },
    async () => undefined,
  );
  assert.equal(refused.ok, false);
  assert.equal(refused.field, "txId");
  assert.equal(manager.calls.length, 2);
  await assert.rejects(
    artifacts.report(
      "export.instructionPdf",
      { txId: "../etc" },
      async () => undefined,
    ),
    { code: "INVALID_ID" },
  );
});

test("a failure to record the event on the server does not fail the export", async (t) => {
  const { tx, records } = await postedWorkspace(t);
  for (const failure of [
    async () => ({ ok: false, code: "WORKSPACE_CHANGED" }),
    async () => {
      throw new Error("offline");
    },
  ]) {
    const manager = fakeManager(records, failure);
    const artifacts = new WorkspaceArtifacts(manager);
    t.after(() => artifacts.clear());
    const result = await artifacts.report(
      "export.instructionPdf",
      { txId: tx.id, language: "ru" },
      async () => undefined,
    );
    assert.equal(result.ok, true);
    assert.equal(result.data.recorded, false);
    assert.ok(existsSync(result.data.path));
    assert.equal(manager.calls.length, 1);
  }
});
