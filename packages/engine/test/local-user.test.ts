import { test } from "node:test";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { Engine } from "../src/protocol/engine.ts";
import { expectFail, tempDir, unwrap, withVault } from "./helpers.ts";

test("local account: saved on create and kept across reopen", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Acct",
        locale: "en",
        localUser: { firstName: " Ani ", lastName: "Petrosyan", role: "owner" },
      }),
    );
    assert.deepEqual(created.localUser, {
      firstName: "Ani",
      lastName: "Petrosyan",
      role: "owner",
    });
    unwrap(await engine.invoke("vault.close", undefined));
    const reopened = unwrap(
      await engine.invoke("vault.open", { path: created.path }),
    );
    assert.equal(reopened.localUser?.lastName, "Petrosyan");
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("local account: a blank name or unknown role is refused", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    expectFail(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Bad",
        localUser: { firstName: " ", lastName: "X", role: "owner" },
      }),
      "VALIDATION",
    );
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
  await withVault(async ({ engine }) => {
    expectFail(
      await engine.invoke("vault.localUser.set", {
        firstName: "A",
        lastName: "B",
        role: "admin" as never,
      }),
      "VALIDATION",
    );
  });
});

test("local account: older vaults have none until one is set", async () => {
  await withVault(async ({ engine }) => {
    const before = unwrap(await engine.invoke("vault.stat", undefined));
    assert.equal(before?.localUser, null);
    const after = unwrap(
      await engine.invoke("vault.localUser.set", {
        firstName: "Gor",
        lastName: "Sargsyan",
        role: "operator",
      }),
    );
    assert.equal(after.localUser?.role, "operator");
  });
});
