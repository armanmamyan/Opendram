import path from "node:path";
import {
  DEFAULT_KYC_CONFIG,
  KYC_STATUSES,
  LEGACY_KYC_STATUS_MAP,
  SCHEMA_VERSION,
  type KycStatus,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import {
  copyDir,
  exists,
  listFiles,
  readText,
  readTextOrNull,
  writeAtomic,
} from "./fs.ts";
import {
  parseFrontmatter,
  stringifyFrontmatter,
  stringifyYaml,
} from "./frontmatter.ts";
import type { VaultPaths } from "./paths.ts";

export interface MigrationReport {
  from: number;
  to: number;
  backupDir: string;
  subjects: number;
  wallets: number;
  cases: number;
  drafts: number;
  kycStatuses: Record<string, number>;
}

/**
 * casp-vault/1 → /2: KYC statuses move to the directional spec enum and
 * subjects gain the engine-owned applicant pointer. Posted transaction rows
 * are hash-covered and are never rewritten (their schemaVersion stays 1).
 *
 * Order matters for crash safety: back up, rewrite records atomically one by
 * one (each rewrite is idempotent), write config/kyc.yaml, and bump
 * vault.yaml last. A crash anywhere before the bump simply re-runs.
 */
export async function migrateIfNeeded(
  paths: VaultPaths,
  rawConfig: Record<string, unknown>,
  stamp: string,
): Promise<MigrationReport | null> {
  const from =
    typeof rawConfig.schemaVersion === "number" ? rawConfig.schemaVersion : 1;
  if (from >= SCHEMA_VERSION) return null;
  try {
    return await migrateV1toV2(paths, rawConfig, stamp);
  } catch (err) {
    if (err instanceof EngineError) throw err;
    throw new EngineError("VAULT_MIGRATION_FAILED", {
      detail: err instanceof Error ? err.message : String(err),
    });
  }
}

async function migrateV1toV2(
  paths: VaultPaths,
  rawConfig: Record<string, unknown>,
  stamp: string,
): Promise<MigrationReport> {
  const backupDir = path.join(
    paths.bakDir,
    `migrate-v1-${stamp.replace(/[:+]/g, "-")}`,
  );
  const toBackup: [string, string][] = [
    [paths.vaultYaml, "vault.yaml"],
    [paths.subjectsDir, "subjects"],
    [paths.walletsDir, "wallets"],
    [paths.casesDir, "cases"],
    [paths.txDraftsDir, "transactions-drafts"],
    [paths.seedDir, "seed"],
  ];
  for (const [src, name] of toBackup) {
    if (await exists(src)) await copyDir(src, path.join(backupDir, name));
  }

  const kycStatuses: Record<string, number> = {};
  const subjects =
    (await rewriteMarkdownDir(paths.subjectsDir, (d) =>
      migrateSubject(d, kycStatuses),
    )) +
    (await rewriteMarkdownDir(paths.seedSubjectsDir, (d) =>
      migrateSubject(d, kycStatuses),
    ));
  const wallets =
    (await rewriteMarkdownDir(paths.walletsDir, bumpVersion)) +
    (await rewriteMarkdownDir(paths.seedWalletsDir, bumpVersion));
  const cases =
    (await rewriteMarkdownDir(paths.casesDir, bumpVersion)) +
    (await rewriteMarkdownDir(paths.seedCasesDir, bumpVersion));

  let drafts = 0;
  for (const file of await listFiles(paths.txDraftsDir, ".json")) {
    const data = JSON.parse(await readText(file)) as Record<string, unknown>;
    if (data.schemaVersion === SCHEMA_VERSION) continue;
    data.schemaVersion = SCHEMA_VERSION;
    await writeAtomic(file, JSON.stringify(data, null, 2) + "\n");
    drafts++;
  }

  if (!(await readTextOrNull(paths.kycYaml)))
    await writeAtomic(paths.kycYaml, stringifyYaml(DEFAULT_KYC_CONFIG));

  await writeAtomic(
    paths.vaultYaml,
    stringifyYaml({ ...rawConfig, schemaVersion: SCHEMA_VERSION }),
  );
  return {
    from: 1,
    to: SCHEMA_VERSION,
    backupDir: path.relative(paths.root, backupDir),
    subjects,
    wallets,
    cases,
    drafts,
    kycStatuses,
  };
}

/** Rewrites every record in `dir`; returns how many files changed. */
async function rewriteMarkdownDir(
  dir: string,
  mutate: (data: Record<string, unknown>) => boolean,
): Promise<number> {
  let changed = 0;
  for (const file of await listFiles(dir, ".md")) {
    const name = path.basename(file);
    if (name === "AGENTS.md" || name === "README.md") continue;
    const { data, body } = parseFrontmatter<Record<string, unknown>>(
      await readText(file),
    );
    if (!data || typeof data !== "object" || !("id" in data)) continue;
    if (!mutate(data)) continue;
    await writeAtomic(file, stringifyFrontmatter(data, body));
    changed++;
  }
  return changed;
}

function bumpVersion(data: Record<string, unknown>): boolean {
  if (data.schemaVersion === SCHEMA_VERSION) return false;
  data.schemaVersion = SCHEMA_VERSION;
  return true;
}

export function mapLegacyKycStatus(value: unknown): KycStatus {
  if (typeof value === "string") {
    if ((KYC_STATUSES as readonly string[]).includes(value))
      return value as KycStatus;
    const mapped = LEGACY_KYC_STATUS_MAP[value];
    if (mapped) return mapped;
  }
  return "not_started";
}

function migrateSubject(
  data: Record<string, unknown>,
  tally: Record<string, number>,
): boolean {
  if (data.schemaVersion === SCHEMA_VERSION) return false;
  const next = mapLegacyKycStatus(data.kycStatus);
  const key = `${String(data.kycStatus)}→${next}`;
  tally[key] = (tally[key] ?? 0) + 1;
  data.schemaVersion = SCHEMA_VERSION;
  data.kycStatus = next;
  if (!("currentApplicantId" in data)) data.currentApplicantId = null;
  if (!("kycOverridden" in data)) data.kycOverridden = false;
  if (next !== "approved") data.verifiedAt = null;
  return true;
}
