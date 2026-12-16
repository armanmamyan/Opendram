import path from "node:path";
import { EngineError } from "../protocol/errors.ts";
import { seedReadmeMd } from "../vault/docs.ts";
import { ensureDir, removeIfExists, writeAtomic } from "../vault/fs.ts";
import { stringifyFrontmatter } from "../vault/frontmatter.ts";
import { appendJsonl } from "../vault/jsonl.ts";
import type { Vault } from "../vault/vault.ts";
import { SEED_IDS, buildSeedDesk } from "./desk.ts";

/**
 * Everything demo goes under seed/. Removal is `rm -rf seed/` plus tombstones
 * for any user-made links that pointed at seed rows. User rows are untouched.
 */
export async function installSeed(vault: Vault): Promise<{ installed: true }> {
  vault.assertWritable();
  if (vault.config.seed.installed)
    throw new EngineError("SEED_ALREADY_INSTALLED");
  const desk = buildSeedDesk(vault.timezone);
  const p = vault.paths;
  await ensureDir(p.seedSubjectsDir);
  await ensureDir(p.seedWalletsDir);
  await ensureDir(p.seedCasesDir);
  await ensureDir(p.seedLinksDir);

  for (const s of desk.subjects)
    await writeAtomic(
      path.join(p.seedSubjectsDir, `${s.meta.id}.md`),
      stringifyFrontmatter(s.meta, s.body),
    );
  for (const w of desk.wallets)
    await writeAtomic(
      path.join(p.seedWalletsDir, `${w.meta.id}.md`),
      stringifyFrontmatter(w.meta, w.body),
    );
  for (const c of desk.cases)
    await writeAtomic(
      path.join(p.seedCasesDir, `${c.meta.id}.md`),
      stringifyFrontmatter(c.meta, c.body),
    );
  await removeIfExists(p.seedTxJsonl);
  for (const tx of desk.transactions) await appendJsonl(p.seedTxJsonl, tx);
  for (const l of desk.subjectWallets)
    await appendJsonl(path.join(p.seedLinksDir, "subject-wallets.jsonl"), l);
  for (const l of desk.subjectTxs)
    await appendJsonl(
      path.join(p.seedLinksDir, "subject-transactions.jsonl"),
      l,
    );
  for (const l of desk.walletTxs)
    await appendJsonl(
      path.join(p.seedLinksDir, "wallet-transactions.jsonl"),
      l,
    );

  // One placeholder "document" — never real ID images.
  const filesDir = path.join(p.seedSubjectsDir, SEED_IDS.personA, "files");
  await ensureDir(filesDir);
  const placeholder =
    "This file stands in for a passport scan in the sample desk. It is intentionally empty.\n";
  await writeAtomic(path.join(filesDir, `${SEED_IDS.fileA}.txt`), placeholder);
  const { sha256Hex } = await import("../vault/canonical.ts");
  await writeAtomic(
    path.join(p.seedSubjectsDir, SEED_IDS.personA, "files.json"),
    JSON.stringify(
      [
        {
          id: SEED_IDS.fileA,
          name: "sample-id-placeholder.txt",
          kind: "id_front",
          sha256: sha256Hex(placeholder),
          size: Buffer.byteLength(placeholder),
          addedAt: desk.subjects[0]!.meta.createdAt,
        },
      ],
      null,
      2,
    ) + "\n",
  );
  await writeAtomic(p.seedReadme, seedReadmeMd());

  await vault.saveConfig((c) => {
    c.seed.installed = true;
    c.seed.removable = true;
  });
  await vault.reload();
  await vault.audit("seed.installed", "vault", vault.config.vaultId, {
    subjects: desk.subjects.length,
    transactions: desk.transactions.length,
  });
  return { installed: true };
}

export async function removeSeed(
  vault: Vault,
): Promise<{ removed: true; prunedLinks: number }> {
  vault.assertWritable();
  if (!vault.config.seed.installed) throw new EngineError("SEED_NOT_INSTALLED");
  const seedIds = new Set<string>();
  for (const [id, r] of vault.state.subjects) if (r.meta.seed) seedIds.add(id);
  for (const [id, r] of vault.state.wallets) if (r.meta.seed) seedIds.add(id);
  for (const [id, t] of vault.state.txs) if (t.seed) seedIds.add(id);
  for (const [id, r] of vault.state.cases) if (r.meta.seed) seedIds.add(id);

  // User-made links that point at seed rows become dangling → tombstone them.
  let pruned = 0;
  for (const l of vault.state.subjectWallets.values()) {
    if (l.seed) continue;
    if (seedIds.has(l.subjectId) || seedIds.has(l.walletId)) {
      await appendJsonl(vault.paths.subjectWalletsJsonl, {
        ...l,
        removed: true,
        rev: l.rev + 1,
      });
      pruned++;
    }
  }
  for (const l of vault.state.subjectTxs.values()) {
    if (l.seed) continue;
    if (seedIds.has(l.subjectId) || seedIds.has(l.txId)) {
      await appendJsonl(vault.paths.subjectTxJsonl, {
        ...l,
        removed: true,
        rev: l.rev + 1,
      });
      pruned++;
    }
  }
  for (const l of vault.state.walletTxs.values()) {
    if (l.seed) continue;
    if (seedIds.has(l.walletId) || seedIds.has(l.txId)) {
      await appendJsonl(vault.paths.walletTxJsonl, {
        ...l,
        removed: true,
        rev: l.rev + 1,
      });
      pruned++;
    }
  }

  await removeIfExists(vault.paths.seedDir);
  await vault.saveConfig((c) => {
    c.seed.installed = false;
  });
  await vault.reload();
  await vault.audit("seed.removed", "vault", vault.config.vaultId, {
    prunedLinks: pruned,
  });
  return { removed: true, prunedLinks: pruned };
}
