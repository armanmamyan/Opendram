import path from "node:path";
import {
  DEFAULT_ASSETS,
  DEFAULT_KYC_CONFIG,
  DEFAULT_NAMING,
  LOCALES,
  SCHEMA_VERSION,
  VAULT_FORMAT,
  assetsConfigSchema,
  namingSchema,
  companyAccountSchema,
  localUserSchema,
  orgConfigSchema,
  vaultConfigSchema,
  type AssetsConfig,
  type AuditEvent,
  type Locale,
  type LocalUser,
  type CompanyAccount,
  type Naming,
  type OrgDetails,
  type VaultConfig,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import {
  agentsMd,
  claudeMd,
  copilotInstructionsMd,
  cursorRuleMd,
  dataModelMd,
  readmeMd,
  subjectsAgentsMd,
  tourMd,
  transactionsAgentsMd,
  kycAgentsMd,
  usingWithAiMd,
  vaultSkillMd,
} from "./docs.ts";
import { proposalsReadmeMd } from "./proposals.ts";
import {
  ensureDir,
  ephemeralVault,
  exists,
  readText,
  readTextOrNull,
  writeAtomic,
} from "./fs.ts";
import {
  parseYaml,
  stringifyFrontmatter,
  stringifyYaml,
} from "./frontmatter.ts";
import { newId } from "./ids.ts";
import { appendJsonl, readJsonl } from "./jsonl.ts";
import { acquireLock } from "./lock.ts";
import {
  CUSTOM_ID,
  DEFAULT_PACK_ID,
  composeActivePack,
  readPackOverrides,
  resolveInitialPack,
  resolvePack,
  toResolved,
  writeCustomPack,
  writePackOverrides,
  writePackSnapshot,
} from "./packs.ts";
import type {
  PackCustomization,
  PackOverride,
  PackResolved,
} from "../schema/pack.ts";
import { VaultPaths } from "./paths.ts";
import { loadState, type LedgerState } from "./state.ts";
import { DEFAULT_TIMEZONE, nowIso } from "./time.ts";
import { ulid } from "ulid";

export interface CreateVaultInput {
  parentDir: string;
  name: string;
  displayName?: string;
  legalName?: string;
  locale?: Locale;
  timezone?: string;
  packId?: string;
  /** Who works this vault; becomes the Operator on new transactions. */
  localUser?: LocalUser;
}

export interface VaultStat {
  path: string;
  vaultId: string;
  format: string;
  schemaVersion: number;
  engineSchemaVersion: number;
  displayName: string;
  legalName: string;
  /** Full organisation details (address, tax id, company accounts …). */
  org: OrgDetails;
  /** The vault's local account; null for vaults made before accounts. */
  localUser: LocalUser | null;
  locale: Locale;
  timezone: string;
  seedInstalled: boolean;
  tourCompleted: boolean;
  hostedLinked: boolean;
  counts: {
    subjects: number;
    wallets: number;
    transactions: number;
    drafts: number;
    cases: number;
  };
  chainOk: boolean;
  chainBreakAt: string | null;
  kycChainOk: boolean;
  kycChainBreakAt: string | null;
  pack: PackResolved;
}

/**
 * One open vault folder. All reads come from `state`; all writes go to disk
 * first and then update `state` so a crash mid-write never desyncs beyond the
 * current operation (the next open rebuilds from files anyway).
 */
export class Vault {
  readonly paths: VaultPaths;
  state: LedgerState;
  readonly actor: string;
  private release: () => Promise<void>;

  private constructor(
    paths: VaultPaths,
    state: LedgerState,
    release: () => Promise<void>,
    actor: string,
  ) {
    this.paths = paths;
    this.state = state;
    this.release = release;
    this.actor = actor;
  }

  get config(): VaultConfig {
    return this.state.config;
  }
  get timezone(): string {
    return this.state.config.timezone;
  }
  now(): string {
    return nowIso(this.timezone);
  }

  // ---- lifecycle -----------------------------------------------------------

  static async create(
    input: CreateVaultInput,
    actor = "local",
  ): Promise<Vault> {
    const folderName = /\.opendram$/.test(input.name)
      ? input.name
      : `${input.name}.opendram`;
    const root = path.join(input.parentDir, folderName);
    const paths = new VaultPaths(root);
    if (await exists(paths.vaultYaml)) throw new EngineError("VAULT_EXISTS");
    let localUser: LocalUser | undefined;
    if (input.localUser !== undefined) {
      const parsed = localUserSchema.safeParse(input.localUser);
      if (!parsed.success)
        throw new EngineError("VALIDATION", {
          field: `localUser.${parsed.error.issues[0]?.path.join(".") ?? ""}`,
        });
      localUser = parsed.data;
    }

    const packId = input.packId || DEFAULT_PACK_ID;
    const initialPack = await resolveInitialPack(packId, input.locale ?? "en");
    const locale: Locale =
      input.locale ??
      ((LOCALES as readonly string[]).includes(initialPack.locale)
        ? (initialPack.locale as Locale)
        : "en");
    const timezone = input.timezone ?? initialPack.timezone ?? DEFAULT_TIMEZONE;
    const config: VaultConfig = {
      format: VAULT_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      vaultId: ulid(),
      createdAt: nowIso(timezone),
      locale,
      timezone,
      pack: { id: packId, version: 1, overridesPath: "config/fields.yaml" },
      org: {
        displayName: input.displayName ?? "My CASP",
        legalName: input.legalName ?? "",
      },
      ...(localUser ? { localUser } : {}),
      seed: { installed: false, removable: true },
      hosted: { linked: false, orgId: null },
      tour: { completed: false },
      interest: { upgrade: false },
      counters: { subject: 0, wallet: 0, tx: 0, case: 0, order: 0 },
    };

    for (const dir of [
      paths.root,
      paths.configDir,
      paths.subjectsDir,
      paths.walletsDir,
      paths.casesDir,
      paths.txDir,
      paths.txDraftsDir,
      paths.linksDir,
      paths.exportsDir,
      paths.proposalsDir,
      paths.proposalsAppliedDir,
      paths.proposalsDismissedDir,
      paths.auditDir,
      paths.conflictsDir,
      paths.indexDir,
      paths.helpDir,
      paths.kycDir,
    ])
      await ensureDir(dir);

    await writeAtomic(paths.vaultYaml, stringifyYaml(config));
    await writeAtomic(paths.kycYaml, stringifyYaml(DEFAULT_KYC_CONFIG));
    await writeAtomic(
      paths.orgYaml,
      stringifyYaml({
        displayName: config.org.displayName,
        legalName: config.org.legalName,
        timezone,
      }),
    );
    await writeAtomic(paths.namingYaml, stringifyYaml(DEFAULT_NAMING[locale]));
    await writeAtomic(paths.assetsYaml, stringifyYaml(DEFAULT_ASSETS));
    await writeAtomic(paths.packYaml, stringifyYaml(initialPack));
    if (!ephemeralVault) {
      await writeAtomic(paths.readmeMd, readmeMd(config));
      await writeHelp(paths);
      await writeAgentPack(paths, config, true);
    }

    const vault = await Vault.open(root, actor);
    await vault.audit("vault.created", "vault", config.vaultId, {});
    return vault;
  }

  static async open(root: string, actor = "local"): Promise<Vault> {
    const paths = new VaultPaths(root);
    const yamlText = await readTextOrNull(paths.vaultYaml);
    if (!yamlText) throw new EngineError("VAULT_NOT_FOUND", { detail: root });
    const rawConfig = parseYaml<Record<string, unknown>>(yamlText);
    if (
      typeof rawConfig.schemaVersion === "number" &&
      rawConfig.schemaVersion > SCHEMA_VERSION
    ) {
      throw new EngineError("VAULT_NEWER_THAN_ENGINE", {
        detail: `vault ${rawConfig.schemaVersion} > engine ${SCHEMA_VERSION}`,
      });
    }
    const parsedConfig = vaultConfigSchema.safeParse(rawConfig);
    if (!parsedConfig.success) {
      throw new EngineError("VAULT_CORRUPT", {
        detail: `vault.yaml: ${parsedConfig.error.issues[0]?.path.join(".")} ${parsedConfig.error.issues[0]?.message}`,
      });
    }
    const config = parsedConfig.data;

    // A private workspace copy has no competing desktop process. The Edge
    // runtime can deny the hostname lookup used by the desktop lock.
    const release = ephemeralVault
      ? async () => {}
      : await acquireLock(paths.lock);
    try {
      const naming = await readYamlOr(
        paths.namingYaml,
        namingSchema,
        DEFAULT_NAMING[config.locale],
      );
      const assets = await readYamlOr(
        paths.assetsYaml,
        assetsConfigSchema,
        DEFAULT_ASSETS,
      );
      const pack = await resolvePack(
        paths,
        config.pack,
        await readPackOverrides(paths),
        config.locale,
      );
      const state = await loadState(paths, config, naming, assets, pack);
      const vault = new Vault(paths, state, release, actor);
      if (!ephemeralVault) await vault.regenerateDocsIfMissing();
      if (!state.kycChainOk) {
        await vault.audit("kyc.chain_broken", "vault", config.vaultId, {
          at: state.kycChainBreakAt,
        });
      }
      if (!state.chainOk) {
        await vault.audit("vault.chain_broken", "vault", config.vaultId, {
          at: state.chainBreakAt,
        });
      }
      return vault;
    } catch (err) {
      await release();
      throw err;
    }
  }

  async close(): Promise<void> {
    await this.release();
  }

  async reload(): Promise<void> {
    this.state = await loadState(
      this.paths,
      this.state.config,
      this.state.naming,
      this.state.assets,
      this.state.pack,
    );
  }

  stat(): VaultStat {
    const c = this.state.config;
    return {
      path: this.paths.root,
      vaultId: c.vaultId,
      format: c.format,
      schemaVersion: c.schemaVersion,
      engineSchemaVersion: SCHEMA_VERSION,
      displayName: c.org.displayName,
      legalName: c.org.legalName,
      org: structuredClone(c.org),
      localUser: c.localUser ? { ...c.localUser } : null,
      locale: c.locale,
      timezone: c.timezone,
      seedInstalled: c.seed.installed,
      tourCompleted: c.tour.completed,
      hostedLinked: c.hosted.linked,
      counts: {
        subjects: [...this.state.subjects.values()].filter(
          (s) => !s.meta.deletedAt,
        ).length,
        wallets: this.state.wallets.size,
        transactions: [...this.state.txs.values()].filter(
          (t) => t.status === "posted",
        ).length,
        drafts: this.state.drafts.size,
        cases: this.state.cases.size,
      },
      chainOk: this.state.chainOk,
      chainBreakAt: this.state.chainBreakAt,
      kycChainOk: this.state.kycChainOk,
      kycChainBreakAt: this.state.kycChainBreakAt,
      pack: this.state.pack,
    };
  }

  async setPack(id: string): Promise<PackResolved> {
    this.assertWritable();
    const previous = this.state.pack.id;
    const pack = toResolved(await composeActivePack(this.paths, id));
    if (pack.id !== id)
      throw new EngineError("PACK_INVALID", {
        detail: `pack.yaml id ${pack.id} does not match requested ${id}`,
      });
    await writePackSnapshot(this.paths, pack);
    this.state.config = vaultConfigSchema.parse({
      ...this.state.config,
      pack: {
        id: pack.id,
        version: pack.version,
        overridesPath: "config/fields.yaml",
        name: pack.name,
        jurisdiction: pack.jurisdiction,
      },
    });
    await writeAtomic(this.paths.vaultYaml, stringifyYaml(this.state.config));
    this.state.pack = pack;
    await this.audit("pack.changed", "vault", this.config.vaultId, {
      before: previous,
      after: pack.id,
    });
    return pack;
  }

  async setPackOverride(overrides: PackOverride): Promise<PackResolved> {
    this.assertWritable();
    const previous = this.state.pack.id;
    await writePackOverrides(this.paths, overrides);
    const pack = await resolvePack(
      this.paths,
      this.state.config.pack,
      overrides,
      this.state.config.locale,
    );
    this.state.pack = pack;
    await this.audit("pack.overridden", "vault", this.config.vaultId, {
      before: previous,
      after: pack.id,
    });
    return pack;
  }

  /** Writes config/custom-pack.yaml. Only the CUSTOM pack can be edited in the app. */
  async customizePack(input: PackCustomization): Promise<PackResolved> {
    this.assertWritable();
    if (this.state.pack.id !== CUSTOM_ID)
      throw new EngineError("PACK_INVALID", {
        detail: "pack.customize only applies to the CUSTOM pack",
      });
    const previous = this.state.pack.id;
    await writeCustomPack(this.paths, input);
    const overrides = await readPackOverrides(this.paths);
    const fields = { ...(overrides.fields ?? {}) };
    let stripped = false;
    for (const key of Object.keys(input.fields ?? {})) {
      if (key in fields) {
        delete fields[key];
        stripped = true;
      }
    }
    if (stripped)
      await writePackOverrides(this.paths, { ...overrides, fields });
    const pack = toResolved(await composeActivePack(this.paths, CUSTOM_ID));
    await writePackSnapshot(this.paths, pack);
    this.state.pack = pack;
    await this.audit("pack.customized", "vault", this.config.vaultId, {
      before: previous,
      after: pack.id,
    });
    return pack;
  }

  // ---- config --------------------------------------------------------------

  async saveConfig(mutate: (c: VaultConfig) => void): Promise<VaultConfig> {
    const next = structuredClone(this.state.config);
    mutate(next);
    vaultConfigSchema.parse(next);
    await writeAtomic(this.paths.vaultYaml, stringifyYaml(next));
    this.state.config = next;
    return next;
  }

  async updateOrg(input: {
    displayName?: string;
    legalName?: string;
    locale?: Locale;
    timezone?: string;
    naming?: Partial<Naming>;
    address?: string;
    taxId?: string;
    registrationNumber?: string;
    phone?: string;
    email?: string;
    companyAccounts?: (Omit<CompanyAccount, "id"> & { id?: string })[];
  }): Promise<VaultStat> {
    const before = {
      ...this.state.config.org,
      locale: this.state.config.locale,
      timezone: this.state.config.timezone,
    };
    let accounts: CompanyAccount[] | undefined;
    if (input.companyAccounts !== undefined) {
      if (!Array.isArray(input.companyAccounts))
        throw new EngineError("VALIDATION", { field: "companyAccounts" });
      const seen = new Set<string>();
      accounts = input.companyAccounts.map((a, i) => {
        const parsed = companyAccountSchema.safeParse({
          ...a,
          id: a?.id?.trim() || `ACC-${ulid()}`,
          ccy: typeof a?.ccy === "string" ? a.ccy.trim().toUpperCase() : a?.ccy,
        });
        if (!parsed.success)
          throw new EngineError("VALIDATION", {
            field: `companyAccounts.${i}.${parsed.error.issues[0]?.path.join(".") ?? ""}`,
            detail: parsed.error.issues[0]?.message,
          });
        if (seen.has(parsed.data.id))
          throw new EngineError("VALIDATION", {
            field: `companyAccounts.${i}.id`,
            detail: "duplicate account id",
          });
        seen.add(parsed.data.id);
        return parsed.data;
      });
    }
    await this.saveConfig((c) => {
      if (input.displayName !== undefined)
        c.org.displayName = input.displayName.trim() || c.org.displayName;
      if (input.legalName !== undefined)
        c.org.legalName = input.legalName.trim();
      for (const key of [
        "address",
        "taxId",
        "registrationNumber",
        "phone",
        "email",
      ] as const) {
        const value = input[key];
        if (value === undefined) continue;
        if (typeof value !== "string")
          throw new EngineError("VALIDATION", { field: key });
        if (value.trim()) c.org[key] = value.trim();
        else delete c.org[key];
      }
      if (accounts !== undefined) {
        if (accounts.length > 0) c.org.companyAccounts = accounts;
        else delete c.org.companyAccounts;
      }
      if (input.locale) c.locale = input.locale;
      if (input.timezone) c.timezone = input.timezone;
    });
    const org = orgConfigSchema.parse({
      ...this.state.config.org,
      timezone: this.state.config.timezone,
    });
    await writeAtomic(this.paths.orgYaml, stringifyYaml(org));
    if (input.naming) {
      const merged = namingSchema.parse({
        ...this.state.naming,
        ...input.naming,
      });
      await writeAtomic(this.paths.namingYaml, stringifyYaml(merged));
      this.state.naming = merged;
    }
    await this.audit("org.updated", "vault", this.state.config.vaultId, {
      before,
      after: this.state.config.org,
    });
    return this.stat();
  }

  async setLocalUser(input: unknown): Promise<VaultStat> {
    const parsed = localUserSchema.safeParse(input);
    if (!parsed.success)
      throw new EngineError("VALIDATION", {
        field: `localUser.${parsed.error.issues[0]?.path.join(".") ?? ""}`,
      });
    await this.saveConfig((c) => {
      c.localUser = parsed.data;
    });
    return this.stat();
  }

  async setTourCompleted(completed: boolean): Promise<void> {
    await this.saveConfig((c) => {
      c.tour.completed = completed;
    });
  }

  async setUpgradeInterest(interested: boolean): Promise<void> {
    await this.saveConfig((c) => {
      c.interest.upgrade = interested;
    });
  }

  async nextLocalNo(kind: keyof VaultConfig["counters"]): Promise<number> {
    let value = 0;
    await this.saveConfig((c) => {
      c.counters[kind] += 1;
      value = c.counters[kind];
    });
    return value;
  }

  // ---- persistence helpers -------------------------------------------------

  async writeMarkdownRecord(
    file: string,
    meta: Record<string, unknown>,
    body: string,
  ): Promise<void> {
    await writeAtomic(file, stringifyFrontmatter(meta, body));
  }

  // ---- audit ---------------------------------------------------------------

  async audit(
    action: string,
    entityType: string,
    entityId: string,
    detail: Record<string, unknown> = {},
  ): Promise<void> {
    const event: AuditEvent = {
      id: ulid(),
      at: this.now(),
      actor: this.actor,
      action,
      entityType,
      entityId,
      detail,
    };
    await appendJsonl(this.paths.auditJsonl, event);
  }

  async auditList(limit = 50): Promise<AuditEvent[]> {
    const rows = await readJsonl<AuditEvent>(this.paths.auditJsonl);
    return rows.slice(-limit).reverse();
  }

  // ---- docs ----------------------------------------------------------------

  private async regenerateDocsIfMissing(): Promise<void> {
    if (!(await exists(this.paths.readmeMd)))
      await writeAtomic(this.paths.readmeMd, readmeMd(this.state.config));
    await writeHelp(this.paths, false);
    await writeAgentPack(this.paths, this.state.config, false);
    for (const dir of [
      this.paths.proposalsDir,
      this.paths.proposalsAppliedDir,
      this.paths.proposalsDismissedDir,
      this.paths.exportsDir,
      this.paths.indexDir,
      this.paths.txDraftsDir,
      this.paths.kycDir,
    ])
      await ensureDir(dir);
  }

  assertWritable(): void {
    if (this.state.config.schemaVersion > SCHEMA_VERSION)
      throw new EngineError("VAULT_NEWER_THAN_ENGINE");
  }
}

async function writeHelp(paths: VaultPaths, overwrite = true): Promise<void> {
  await ensureDir(paths.helpDir);
  const files: [string, string][] = [
    ["USING-WITH-AI.md", usingWithAiMd()],
    ["DATA-MODEL.md", dataModelMd()],
    ["TOUR.md", tourMd()],
  ];
  for (const [name, content] of files) {
    const target = path.join(paths.helpDir, name);
    if (overwrite || !(await exists(target)))
      await writeAtomic(target, content);
  }
}

/** Cross-tool agent pack. Never overwrite a file the operator already edited. */
async function writeAgentPack(
  paths: VaultPaths,
  config: VaultConfig,
  overwrite: boolean,
): Promise<void> {
  const skill = vaultSkillMd();
  const files: [string, string][] = [
    [paths.agentsMd, agentsMd(config)],
    [paths.claudeMd, claudeMd()],
    [paths.copilotInstructions, copilotInstructionsMd()],
    [paths.cursorRule, cursorRuleMd()],
    [paths.skillMd("agents"), skill],
    [paths.skillMd("claude"), skill],
    [paths.skillMd("github"), skill],
    [paths.subjectsAgentsMd, subjectsAgentsMd()],
    [paths.transactionsAgentsMd, transactionsAgentsMd()],
    [paths.kycAgentsMd, kycAgentsMd()],
    [paths.proposalsReadme, proposalsReadmeMd()],
  ];
  for (const [target, content] of files) {
    if (overwrite || !(await exists(target)))
      await writeAtomic(target, content);
  }
}

async function readYamlOr<T>(
  file: string,
  schema: { parse: (v: unknown) => T },
  fallback: T,
): Promise<T> {
  const text = await readTextOrNull(file);
  if (!text) {
    await writeAtomic(file, stringifyYaml(fallback));
    return fallback;
  }
  try {
    return schema.parse(parseYaml(text));
  } catch (err) {
    throw new EngineError("VAULT_CORRUPT", {
      detail: `${path.basename(file)}: ${err instanceof Error ? err.message.split("\n")[0] : String(err)}`,
    });
  }
}

export { readText, newId };
