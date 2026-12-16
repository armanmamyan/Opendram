import assert from "node:assert/strict";
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { Engine } from "../src/protocol/engine.ts";
import { GENESIS_HASH, hashRecord } from "../src/vault/canonical.ts";
import {
  parseFrontmatter,
  stringifyFrontmatter,
} from "../src/vault/frontmatter.ts";
import {
  approveKyc,
  personAndWallets,
  tempDir,
  txInput,
  unwrap,
} from "./helpers.ts";

/** Turn a freshly made v2 vault into what a v1 build would have left on disk. */
async function downgradeToV1(root: string, kycStatus: string): Promise<void> {
  const yaml = path.join(root, "vault.yaml");
  await writeFile(
    yaml,
    (await readFile(yaml, "utf8")).replace(
      "schemaVersion: 2",
      "schemaVersion: 1",
    ),
  );
  await rm(path.join(root, "config", "kyc.yaml"), { force: true });
  await rm(path.join(root, "kyc"), { recursive: true, force: true });
  const subjectsDir = path.join(root, "subjects");
  for (const name of await readdir(subjectsDir)) {
    if (!name.endsWith(".md") || name === "AGENTS.md") continue;
    const file = path.join(subjectsDir, name);
    const { data, body } = parseFrontmatter<Record<string, unknown>>(
      await readFile(file, "utf8"),
    );
    delete data.currentApplicantId;
    delete data.kycOverridden;
    data.schemaVersion = 1;
    data.kycStatus = kycStatus;
    await writeFile(file, stringifyFrontmatter(data, body));
  }
  // Re-chain posted rows as schemaVersion 1, as a v1 build wrote them.
  const txRoot = path.join(root, "transactions");
  let prev = GENESIS_HASH;
  for (const year of (await readdir(txRoot))
    .filter((d) => /^\d{4}$/.test(d))
    .sort()) {
    for (const month of (await readdir(path.join(txRoot, year))).sort()) {
      const file = path.join(txRoot, year, month);
      const rows = (await readFile(file, "utf8"))
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l));
      const out = rows.map((r) => {
        const { hash: _h, ...rest } = r;
        const next = { ...rest, schemaVersion: 1, prevHash: prev };
        const hash = hashRecord(next);
        prev = hash;
        return JSON.stringify({ ...next, hash });
      });
      await writeFile(file, out.join("\n") + "\n");
    }
  }
}

test("v1 vault migrates to v2: statuses mapped, backup kept, chain intact, idempotent", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Old",
        locale: "en",
      }),
    );
    const { person, w1 } = await personAndWallets(engine);
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    unwrap(await engine.invoke("vault.close", undefined));
    await downgradeToV1(created.path, "verified");

    const opened = unwrap(
      await engine.invoke("vault.open", { path: created.path }),
    );
    assert.equal(opened.schemaVersion, 2);
    assert.equal(opened.chainOk, true);
    const s = unwrap(
      await engine.invoke("subject.get", { id: person.meta.id }),
    );
    assert.equal(s.meta.kycStatus, "approved");
    assert.equal(s.meta.currentApplicantId, null);
    assert.equal(s.meta.schemaVersion, 2);
    assert.equal(
      unwrap(await engine.invoke("tx.chain.verify", undefined)).ok,
      true,
    );
    const cfg = unwrap(await engine.invoke("kyc.config.get", undefined));
    assert.equal(cfg.defaultMethod, "manual");
    const bak = await readdir(path.join(created.path, ".bak"));
    assert.ok(bak.some((d) => d.startsWith("migrate-v1-")));
    const audit = unwrap(await engine.invoke("audit.list", { limit: 5 }));
    assert.ok(audit.some((e) => e.action === "vault.migrated"));

    // Posted v1 rows keep their version and still verify; new rows are v2.
    const tx = unwrap(await engine.invoke("tx.list", undefined));
    assert.equal(tx[0]!.schemaVersion, 1);
    const voided = unwrap(
      await engine.invoke("tx.void", { id: tx[0]!.id, reason: "test" }),
    );
    assert.equal(voided.schemaVersion, 2);

    unwrap(await engine.invoke("vault.close", undefined));
    const again = unwrap(
      await engine.invoke("vault.open", { path: created.path }),
    );
    assert.equal(again.schemaVersion, 2);
    assert.equal(
      (await readdir(path.join(created.path, ".bak"))).filter((d) =>
        d.startsWith("migrate-v1-"),
      ).length,
      1,
      "second open does not migrate again",
    );
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("legacy statuses map to the spec enum", async () => {
  const cases: [string, string][] = [
    ["missing", "not_started"],
    ["collected", "pending"],
    ["failed", "rejected"],
    ["expired", "expired"],
  ];
  for (const [legacy, expected] of cases) {
    const dir = await tempDir();
    const engine = new Engine({ actor: "test" });
    try {
      const created = unwrap(
        await engine.invoke("vault.create", {
          parentDir: dir,
          name: "Map",
          locale: "en",
        }),
      );
      const { person } = await personAndWallets(engine, { approved: false });
      unwrap(await engine.invoke("vault.close", undefined));
      await downgradeToV1(created.path, legacy);
      unwrap(await engine.invoke("vault.open", { path: created.path }));
      const s = unwrap(
        await engine.invoke("subject.get", { id: person.meta.id }),
      );
      assert.equal(s.meta.kycStatus, expected, legacy);
      // Migrated users go through the normal gate.
      if (expected !== "approved") await approveKyc(engine, person.meta.id);
    } finally {
      await engine.close();
      await rm(dir, { recursive: true, force: true });
    }
  }
});
