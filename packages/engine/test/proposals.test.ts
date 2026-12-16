import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { test } from "node:test";
import { expectFail, unwrap, withVault } from "./helpers.ts";

test("vault create ships a cross-tool agent pack", async () => {
  await withVault(async ({ vaultPath }) => {
    const agents = await readFile(path.join(vaultPath, "AGENTS.md"), "utf8");
    assert.match(agents, /Read first/);
    assert.match(agents, /\.agents\/skills\/open-dram-vault\/SKILL.md/);

    const claude = await readFile(path.join(vaultPath, "CLAUDE.md"), "utf8");
    assert.match(claude, /@AGENTS.md/);

    const skill = await readFile(
      path.join(vaultPath, ".agents", "skills", "open-dram-vault", "SKILL.md"),
      "utf8",
    );
    assert.match(skill, /^---\nname: open-dram-vault/m);

    const claudeSkill = await readFile(
      path.join(vaultPath, ".claude", "skills", "open-dram-vault", "SKILL.md"),
      "utf8",
    );
    assert.equal(skill, claudeSkill);

    await readFile(
      path.join(vaultPath, ".github", "copilot-instructions.md"),
      "utf8",
    );
    await readFile(
      path.join(vaultPath, ".cursor", "rules", "open-dram-vault.mdc"),
      "utf8",
    );
    await readFile(path.join(vaultPath, "subjects", "AGENTS.md"), "utf8");
    await readFile(path.join(vaultPath, "transactions", "AGENTS.md"), "utf8");
  });
});

test("proposal apply upserts a subject and archives the file", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const file = path.join(vaultPath, "proposals", "new-person.json");
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      file,
      JSON.stringify({
        kind: "subject.upsert",
        payload: {
          kind: "natural_person",
          displayName: "Proposed Person",
          firstName: "Proposed",
          lastName: "Person",
        },
        note: "from agent",
      }),
    );

    const listed = unwrap(await engine.invoke("proposal.list", undefined));
    assert.equal(listed.length, 1);
    assert.equal(listed[0]?.file, "new-person.json");
    assert.equal(listed[0]?.valid, true);
    assert.equal(listed[0]?.kind, "subject.upsert");

    const applied = unwrap(
      await engine.invoke("proposal.apply", { file: "new-person.json" }),
    );
    assert.equal(applied.op, "subject.upsert");

    const subjects = unwrap(await engine.invoke("subject.list", undefined));
    assert.equal(
      subjects.some((s) => s.displayName === "Proposed Person"),
      true,
    );

    const after = unwrap(await engine.invoke("proposal.list", undefined));
    assert.equal(after.length, 0);

    const archived = await readFile(
      path.join(vaultPath, "proposals", "applied", "new-person.json"),
      "utf8",
    );
    assert.match(archived, /Proposed Person/);
  });
});

test("proposal dismiss archives without applying", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      path.join(vaultPath, "proposals", "skip.json"),
      JSON.stringify({
        kind: "wallet.upsert",
        payload: {
          chain: "bitcoin",
          address: "bc1qproposal0000000000000000000000000001",
        },
      }),
    );
    unwrap(await engine.invoke("proposal.dismiss", { file: "skip.json" }));
    const wallets = unwrap(await engine.invoke("wallet.list", undefined));
    assert.equal(wallets.length, 0);
    await readFile(
      path.join(vaultPath, "proposals", "dismissed", "skip.json"),
      "utf8",
    );
  });
});

test("proposal apply rejects path traversal and posted-tx kinds", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      path.join(vaultPath, "proposals", "bad.json"),
      JSON.stringify({
        kind: "tx.post",
        payload: {},
      }),
    );
    expectFail(
      await engine.invoke("proposal.apply", { file: "bad.json" }),
      "VALIDATION",
    );
    expectFail(
      await engine.invoke("proposal.apply", { file: "../vault.yaml" }),
      "VALIDATION",
    );
  });
});
