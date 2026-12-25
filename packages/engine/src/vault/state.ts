import path from "node:path";
import { z } from "zod";
import {
  caseSchema,
  fileListSchema,
  subjectSchema,
  subjectTxLinkSchema,
  subjectWalletLinkSchema,
  transactionDraftSchema,
  transactionSchema,
  walletSchema,
  walletTxLinkSchema,
  kycConfigSchema,
  kycEventSchema,
  rateEntrySchema,
  kytEntrySchema,
  riskAssessmentSchema,
  riskFormSchema,
  orderSchema,
  txEventSchema,
  DEFAULT_KYC_CONFIG,
  type Applicant,
  type AssetsConfig,
  type KycConfig,
  type KycEvent,
  type CaseRecord,
  type FileEntry,
  type Naming,
  type PackResolved,
  type RateEntry,
  type KytEntry,
  type RiskAssessment,
  type RiskForm,
  type OrderRecord,
  type SubjectRecord,
  type SubjectTxLink,
  type SubjectWalletLink,
  type Transaction,
  type TransactionDraft,
  type TxEvent,
  type VaultConfig,
  type WalletRecord,
  type WalletTxLink,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { GENESIS_HASH, hashRecord } from "./canonical.ts";
import { listDirs, listFiles, readText, readTextOrNull } from "./fs.ts";
import { parseFrontmatter, parseYaml } from "./frontmatter.ts";
import { applyKycEvent } from "./kyc-projection.ts";
import { verifyRows } from "./chain.ts";
import { readJsonl, reduceByRev } from "./jsonl.ts";
import type { VaultPaths } from "./paths.ts";

/**
 * Everything the engine knows about an open vault, in memory. The folder is
 * the database; this is a disposable read model rebuilt on open. Vaults are
 * small (thousands of rows), so full reload is fast and keeps the code simple.
 */
export interface LedgerState {
  config: VaultConfig;
  naming: Naming;
  assets: AssetsConfig;
  pack: PackResolved;
  subjects: Map<string, SubjectRecord>;
  wallets: Map<string, WalletRecord>;
  cases: Map<string, CaseRecord>;
  orders: Map<string, OrderRecord>;
  /** Chained rows: posted, void, adjustment. Seed rows included when installed. */
  txs: Map<string, Transaction>;
  /** Append order of the main chain (non-seed). */
  chainOrder: string[];
  drafts: Map<string, TransactionDraft>;
  subjectWallets: Map<string, SubjectWalletLink>;
  subjectTxs: Map<string, SubjectTxLink>;
  walletTxs: Map<string, WalletTxLink>;
  files: Map<string, FileEntry[]>;
  chainHead: string;
  chainOk: boolean;
  chainBreakAt: string | null;
  kyc: KycConfig;
  applicants: Map<string, Applicant>;
  /** kyc/events.jsonl, in append order. Small; kept for history views. */
  kycEvents: KycEvent[];
  kycChainHead: string;
  kycChainOk: boolean;
  kycChainBreakAt: string | null;
  /** Live daily rates keyed `${date}|${asset}` (newest line wins). */
  rates: Map<string, RateEntry>;
  /** kyt/events.jsonl in append order. */
  kyt: KytEntry[];
  kytChainHead: string;
  kytChainOk: boolean;
  kytChainBreakAt: string | null;
  /** transactions/events.jsonl in append order. */
  txEvents: TxEvent[];
  /** Same rows grouped by txId, append order kept. */
  txEventsByTx: Map<string, TxEvent[]>;
  txEventsChainHead: string;
  txEventsChainOk: boolean;
  txEventsChainBreakAt: string | null;
  /** config/risk-forms/*.yaml (built-in defaults are merged on read). */
  riskForms: Map<string, RiskForm>;
  riskAssessments: RiskAssessment[];
  riskChainHead: string;
  riskChainOk: boolean;
  riskChainBreakAt: string | null;
}

export async function loadState(
  paths: VaultPaths,
  config: VaultConfig,
  naming: Naming,
  assets: AssetsConfig,
  pack: PackResolved,
): Promise<LedgerState> {
  const state: LedgerState = {
    config,
    naming,
    assets,
    pack,
    subjects: new Map(),
    wallets: new Map(),
    cases: new Map(),
    orders: new Map(),
    txs: new Map(),
    chainOrder: [],
    drafts: new Map(),
    subjectWallets: new Map(),
    subjectTxs: new Map(),
    walletTxs: new Map(),
    files: new Map(),
    chainHead: GENESIS_HASH,
    chainOk: true,
    chainBreakAt: null,
    kyc: DEFAULT_KYC_CONFIG,
    applicants: new Map(),
    kycEvents: [],
    kycChainHead: GENESIS_HASH,
    kycChainOk: true,
    kycChainBreakAt: null,
    rates: new Map(),
    kyt: [],
    kytChainHead: GENESIS_HASH,
    kytChainOk: true,
    kytChainBreakAt: null,
    txEvents: [],
    txEventsByTx: new Map(),
    txEventsChainHead: GENESIS_HASH,
    txEventsChainOk: true,
    txEventsChainBreakAt: null,
    riskForms: new Map(),
    riskAssessments: [],
    riskChainHead: GENESIS_HASH,
    riskChainOk: true,
    riskChainBreakAt: null,
  };

  await loadMarkdownDir(paths.subjectsDir, subjectSchema, state.subjects);
  await loadMarkdownDir(paths.walletsDir, walletSchema, state.wallets);
  await loadMarkdownDir(paths.casesDir, caseSchema, state.cases);
  await loadMarkdownDir(paths.ordersDir, orderSchema, state.orders);

  for (const [id] of state.subjects) {
    const text = await readTextOrNull(paths.subjectFilesJson(id));
    if (text) state.files.set(id, fileListSchema.parse(JSON.parse(text)));
  }

  await loadChain(paths, state);
  await loadKyc(paths, state);
  await loadDrafts(paths, state);
  await loadRates(paths, state);
  await loadKyt(paths, state);
  await loadTxEvents(paths, state);
  await loadRisk(paths, state);
  await loadLinks(
    paths.subjectWalletsJsonl,
    paths.subjectTxJsonl,
    paths.walletTxJsonl,
    state,
  );

  if (config.seed.installed) await loadSeedOverlay(paths, state);
  return state;
}

async function loadMarkdownDir<T extends { id: string }>(
  dir: string,
  schema: z.ZodType<T>,
  into: Map<string, { meta: T; body: string }>,
): Promise<void> {
  for (const file of await listFiles(dir, ".md")) {
    const name = path.basename(file);
    if (name === "AGENTS.md" || name === "README.md") continue;
    const text = await readText(file);
    const { data, body } = parseFrontmatter(text);
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new EngineError("VAULT_CORRUPT", {
        detail: `${path.basename(file)}: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    }
    into.set(parsed.data.id, { meta: { ...data, ...parsed.data }, body });
  }
}

async function loadChain(paths: VaultPaths, state: LedgerState): Promise<void> {
  const years = await listDirs(paths.txDir);
  let prev = GENESIS_HASH;
  for (const yearDir of years) {
    if (path.basename(yearDir) === "drafts") continue;
    for (const file of await listFiles(yearDir, ".jsonl")) {
      const rows = await readJsonl<Record<string, unknown>>(file);
      for (const raw of rows) {
        const parsed = transactionSchema.safeParse(raw);
        if (!parsed.success) {
          throw new EngineError("VAULT_CORRUPT", {
            detail: `${path.relative(paths.root, file)}: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
          });
        }
        const tx = { ...raw, ...parsed.data };
        if (state.chainOk) {
          if (
            tx.prevHash !== prev ||
            hashRecord(tx as Record<string, unknown>) !== tx.hash
          ) {
            state.chainOk = false;
            state.chainBreakAt = tx.id;
          }
        }
        prev = tx.hash;
        state.txs.set(tx.id, tx);
        state.chainOrder.push(tx.id);
      }
    }
  }
  state.chainHead = prev;
}

async function loadKyc(paths: VaultPaths, state: LedgerState): Promise<void> {
  const yamlText = await readTextOrNull(paths.kycYaml);
  if (yamlText) {
    const parsed = kycConfigSchema.safeParse(parseYaml(yamlText) ?? {});
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `kyc.yaml: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    state.kyc = parsed.data;
  }
  let prev = GENESIS_HASH;
  for (const raw of await readJsonl<Record<string, unknown>>(
    paths.kycEventsJsonl,
  )) {
    const parsed = kycEventSchema.safeParse(raw);
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `kyc/events.jsonl: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    const ev = parsed.data;
    if (
      state.kycChainOk &&
      (ev.prevHash !== prev || hashRecord(raw) !== ev.hash)
    ) {
      state.kycChainOk = false;
      state.kycChainBreakAt = ev.id;
    }
    prev = ev.hash;
    state.kycEvents.push(ev);
    applyKycEvent(state.applicants, ev);
  }
  state.kycChainHead = prev;
}

async function loadRates(paths: VaultPaths, state: LedgerState): Promise<void> {
  for (const raw of await readJsonl(paths.ratesJsonl)) {
    const parsed = rateEntrySchema.safeParse(raw);
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `rates/rates.jsonl: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    const row = parsed.data;
    const key = rateKey(row.date, row.asset, row.quote);
    if (row.removed) state.rates.delete(key);
    else state.rates.set(key, row);
  }
}

async function loadKyt(paths: VaultPaths, state: LedgerState): Promise<void> {
  for (const raw of await readJsonl(paths.kytEventsJsonl)) {
    const parsed = kytEntrySchema.safeParse(raw);
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `kyt/events.jsonl: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    state.kyt.push(parsed.data);
  }
  const chain = verifyRows(state.kyt);
  state.kytChainOk = chain.ok;
  state.kytChainBreakAt = chain.breakAt;
  state.kytChainHead = state.kyt.at(-1)?.hash ?? GENESIS_HASH;
}

async function loadTxEvents(
  paths: VaultPaths,
  state: LedgerState,
): Promise<void> {
  for (const raw of await readJsonl(paths.txEventsJsonl)) {
    const parsed = txEventSchema.safeParse(raw);
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `transactions/events.jsonl: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    const ev = parsed.data;
    state.txEvents.push(ev);
    const list = state.txEventsByTx.get(ev.txId) ?? [];
    list.push(ev);
    state.txEventsByTx.set(ev.txId, list);
  }
  const chain = verifyRows(state.txEvents);
  state.txEventsChainOk = chain.ok;
  state.txEventsChainBreakAt = chain.breakAt;
  state.txEventsChainHead = state.txEvents.at(-1)?.hash ?? GENESIS_HASH;
}

async function loadRisk(paths: VaultPaths, state: LedgerState): Promise<void> {
  for (const file of await listFiles(paths.riskFormsDir, ".yaml")) {
    const parsed = riskFormSchema.safeParse(parseYaml(await readText(file)));
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `${path.relative(paths.root, file)}: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    state.riskForms.set(parsed.data.id, parsed.data);
  }
  for (const raw of await readJsonl(paths.riskAssessmentsJsonl)) {
    const parsed = riskAssessmentSchema.safeParse(raw);
    if (!parsed.success)
      throw new EngineError("VAULT_CORRUPT", {
        detail: `risk/assessments.jsonl: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}`,
      });
    state.riskAssessments.push(parsed.data);
  }
  const chain = verifyRows(state.riskAssessments);
  state.riskChainOk = chain.ok;
  state.riskChainBreakAt = chain.breakAt;
  state.riskChainHead = state.riskAssessments.at(-1)?.hash ?? GENESIS_HASH;
}

/** Quote is part of the key: an AMD rate must never answer for GEL or EUR. */
export function rateKey(date: string, asset: string, quote: string): string {
  return `${date}|${asset.toUpperCase()}|${quote.toUpperCase()}`;
}

async function loadDrafts(
  paths: VaultPaths,
  state: LedgerState,
): Promise<void> {
  for (const file of await listFiles(paths.txDraftsDir, ".json")) {
    const draft = transactionDraftSchema.parse(
      JSON.parse(await readText(file)),
    );
    state.drafts.set(draft.id, draft);
  }
}

async function loadLinks(
  subjectWalletsFile: string,
  subjectTxFile: string,
  walletTxFile: string,
  state: LedgerState,
): Promise<void> {
  for (const [, row] of reduceByRev(
    (await readJsonl(subjectWalletsFile)).map((r) =>
      subjectWalletLinkSchema.parse(r),
    ),
  ))
    state.subjectWallets.set(row.id, row);
  for (const [, row] of reduceByRev(
    (await readJsonl(subjectTxFile)).map((r) => subjectTxLinkSchema.parse(r)),
  ))
    state.subjectTxs.set(row.id, row);
  for (const [, row] of reduceByRev(
    (await readJsonl(walletTxFile)).map((r) => walletTxLinkSchema.parse(r)),
  ))
    state.walletTxs.set(row.id, row);
}

/** Seed rows live under seed/ and are overlaid read-only (own hash chain). */
async function loadSeedOverlay(
  paths: VaultPaths,
  state: LedgerState,
): Promise<void> {
  await loadMarkdownDir(paths.seedSubjectsDir, subjectSchema, state.subjects);
  await loadMarkdownDir(paths.seedWalletsDir, walletSchema, state.wallets);
  await loadMarkdownDir(paths.seedCasesDir, caseSchema, state.cases);
  for (const raw of await readJsonl(paths.seedTxJsonl)) {
    const tx = transactionSchema.parse(raw);
    state.txs.set(tx.id, tx);
  }
  await loadLinks(
    path.join(paths.seedLinksDir, "subject-wallets.jsonl"),
    path.join(paths.seedLinksDir, "subject-transactions.jsonl"),
    path.join(paths.seedLinksDir, "wallet-transactions.jsonl"),
    state,
  );
  for (const [id, rec] of state.subjects) {
    if (!rec.meta.seed) continue;
    const text = await readTextOrNull(
      path.join(paths.seedSubjectsDir, id, "files.json"),
    );
    if (text) state.files.set(id, fileListSchema.parse(JSON.parse(text)));
  }
}
