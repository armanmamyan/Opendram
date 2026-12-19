import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, mock, test } from "node:test";

const userData = mkdtempSync(path.join(os.tmpdir(), "opendram-sessions-"));
after(() => rmSync(userData, { recursive: true, force: true }));
mock.module("electron", {
  namedExports: {
    app: { getPath: () => userData },
    safeStorage: {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => "test",
      encryptString: (text) => Buffer.from(text),
      decryptString: (data) => data.toString(),
    },
  },
});
const { isSignedIn, loadWorkspaces, saveWorkspaces } =
  await import("../src/main/workspace/session.ts");
const file = path.join(userData, "workspace-sessions.bin");
const credentials = { access_token: "a", refresh_token: "r", expires_at: 1 };
const workspace = (letter, extra) => ({
  project: letter.repeat(20),
  publishableKey: "sb_publishable_abcdefgh12345678",
  name: letter,
  ...extra,
});

test("signed-out workspaces survive a restart and invalid entries are dropped", () => {
  writeFileSync(
    file,
    JSON.stringify([
      workspace("a", { credentials }),
      workspace("b", { credentials: null, email: "member@example.com" }),
      workspace("c", { credentials: { access_token: "only" } }),
      workspace("d", {}),
      workspace("e", { credentials: null, email: 5 }),
    ]),
  );
  const loaded = loadWorkspaces();
  assert.deepEqual([...loaded.keys()], ["a".repeat(20), "b".repeat(20)]);
  assert.equal(isSignedIn(loaded.get("a".repeat(20))), true);
  assert.equal(isSignedIn(loaded.get("b".repeat(20))), false);
  assert.equal(loaded.get("b".repeat(20)).email, "member@example.com");
  saveWorkspaces(loaded);
  assert.equal(JSON.parse(readFileSync(file)).length, 2);
});
