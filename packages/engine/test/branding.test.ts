import assert from "node:assert/strict";
import { readFile, rename } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { unwrap, withVault } from "./helpers.ts";

test("new vaults use Open Dram branding and old vault folders still reopen", async () => {
  await withVault(async ({ engine, vaultPath, dir }) => {
    assert.equal(path.extname(vaultPath), ".opendram");
    for (const file of [
      "AGENTS.md",
      "README.md",
      "HELP/USING-WITH-AI.md",
      ".agents/skills/open-dram-vault/SKILL.md",
    ]) {
      const text = await readFile(path.join(vaultPath, file), "utf8");
      assert.match(text, /Open Dram/);
      assert.doesNotMatch(text, /RegTech|regtech/);
    }
    await engine.close();
    const renamed = path.join(dir, "Renamed folder");
    await rename(vaultPath, renamed);
    const reopened = unwrap(
      await engine.invoke("vault.open", { path: renamed }),
    );
    assert.equal(reopened.path, renamed);
    assert.equal(reopened.displayName, "Test Desk");
    assert.equal(reopened.chainOk, true);
  });
});
