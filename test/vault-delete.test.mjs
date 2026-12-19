import assert from "node:assert/strict";
import test from "node:test";
import { deleteVault } from "../src/main/vault-delete.ts";

const team = {
  provider: "supabase",
  project: "abcdefghijklmnopqrst",
  name: "Team",
};

function harness({
  entry,
  active = null,
  uploadError,
  role = "owner",
  open = null,
}) {
  const calls = [];
  let current = active;
  const deps = {
    recents: {
      list: () => [entry],
      remove: (p) => calls.push(["remove", p]),
    },
    resolve: async (p) => p,
    isVault: async () => true,
    openVaultPath: async () => open,
    closeOpenVault: async () => calls.push(["closeVault"]),
    workspace: {
      status: () => current,
      reopen: async (target, quiet) => {
        calls.push(["reopen", target.project, quiet]);
        current = { ...target, profile: { name: "x" } };
      },
      close: (quiet) => {
        calls.push(["close", quiet]);
        current = null;
      },
      api: async () => ({ role }),
    },
    upload: async (p) => {
      calls.push(["upload", p]);
      if (uploadError) throw uploadError;
    },
    trash: async (p) => calls.push(["trash", p]),
    clearLastVault: (p) => calls.push(["clearLast", p]),
  };
  return { deps, calls, state: () => current };
}

test("a vault never uploaded goes to the Trash without touching a workspace", async () => {
  const { deps, calls } = harness({
    entry: { path: "/v/A", displayName: "A", lastOpenedAt: "" },
  });
  assert.deepEqual(await deleteVault("/v/A", deps), { uploadedTo: null });
  assert.deepEqual(
    calls.map(([name]) => name),
    ["trash", "remove", "clearLast"],
  );
});

test("an uploaded vault is uploaded again before deletion, then the window state is restored", async () => {
  const { deps, calls, state } = harness({
    entry: {
      path: "/v/A",
      displayName: "A",
      lastOpenedAt: "",
      archived: true,
      workspace: team,
    },
  });
  assert.deepEqual(await deleteVault("/v/A", deps), { uploadedTo: "Team" });
  assert.deepEqual(
    calls.map(([name]) => name),
    ["reopen", "upload", "close", "trash", "remove", "clearLast"],
  );
  assert.equal(calls[0][2], true, "switches quietly");
  assert.equal(state(), null);
});

test("a failed upload deletes nothing and returns to the workspace that was open", async () => {
  const other = {
    provider: "supabase",
    project: "zyxwvutsrqponmlkjihg",
    publishableKey: "k",
    profile: {},
  };
  const { deps, calls, state } = harness({
    entry: {
      path: "/v/A",
      displayName: "A",
      lastOpenedAt: "",
      workspace: team,
    },
    active: other,
    uploadError: Object.assign(new Error("x"), {
      code: "IMPORT_REQUIRES_EMPTY_WORKSPACE",
    }),
  });
  await assert.rejects(deleteVault("/v/A", deps), /x/);
  assert.ok(!calls.some(([name]) => name === "trash"));
  assert.equal(state().project, other.project);
});

test("only an owner can upload before deleting", async () => {
  const { deps, calls } = harness({
    entry: {
      path: "/v/A",
      displayName: "A",
      lastOpenedAt: "",
      workspace: team,
    },
    active: { ...team, publishableKey: "k", profile: {} },
    role: "operator",
  });
  await assert.rejects(deleteVault("/v/A", deps), { code: "OWNER_REQUIRED" });
  assert.ok(!calls.some(([name]) => name === "trash" || name === "close"));
});

test("the open vault is closed before it is moved, and unknown folders are refused", async () => {
  const { deps, calls } = harness({
    entry: { path: "/v/A", displayName: "A", lastOpenedAt: "" },
    open: "/v/A",
  });
  await deleteVault("/v/A", deps);
  assert.deepEqual(calls[0], ["closeVault"]);
  await assert.rejects(deleteVault("/etc", deps), { code: "VAULT_NOT_FOUND" });
});
