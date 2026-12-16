import {
  SCHEMA_VERSION,
  walletInputSchema,
  walletSchema,
  type Wallet,
  type WalletInput,
  type WalletRecord,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { stripUndefined } from "./subjects.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export interface WalletListItem extends Wallet {
  subjectCount: number;
  txCount: number;
  subjectNames: string[];
}

export interface WalletListQuery {
  query?: string;
  chain?: Wallet["chain"];
  unlinkedOnly?: boolean;
  limit?: number;
}

export function decorateWallet(
  vault: Vault,
  rec: WalletRecord,
): WalletListItem {
  const s = vault.state;
  const id = rec.meta.id;
  const subjectNames: string[] = [];
  for (const l of s.subjectWallets.values()) {
    if (l.walletId !== id) continue;
    const subj = s.subjects.get(l.subjectId);
    if (subj && !subj.meta.deletedAt) subjectNames.push(subj.meta.displayName);
  }
  let txCount = 0;
  for (const l of s.walletTxs.values())
    if (l.walletId === id && s.txs.get(l.txId)?.status === "posted") txCount++;
  return {
    ...rec.meta,
    subjectCount: subjectNames.length,
    txCount,
    subjectNames,
  };
}

export function listWallets(
  vault: Vault,
  q: WalletListQuery = {},
): WalletListItem[] {
  const needle = q.query?.trim().toLowerCase();
  const items: WalletListItem[] = [];
  for (const rec of vault.state.wallets.values()) {
    const m = rec.meta;
    if (q.chain && m.chain !== q.chain) continue;
    if (needle) {
      const hay = [
        m.address,
        m.addressNormalized ?? "",
        m.label,
        m.chain,
        `#${m.localNo}`,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) continue;
    }
    const item = decorateWallet(vault, rec);
    if (q.unlinkedOnly && item.subjectCount > 0) continue;
    items.push(item);
  }
  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return q.limit ? items.slice(0, q.limit) : items;
}

export function getWallet(
  vault: Vault,
  id: string,
): WalletRecord & { summary: WalletListItem } {
  const rec = vault.state.wallets.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  return { ...rec, summary: decorateWallet(vault, rec) };
}

/** Same address on two chains = two wallet records. Address is stored as typed. */
export async function upsertWallet(
  vault: Vault,
  raw: unknown,
): Promise<WalletRecord> {
  vault.assertWritable();
  const input: WalletInput = validate(walletInputSchema, raw);
  const now = vault.now();
  const existing = input.id ? vault.state.wallets.get(input.id) : undefined;
  if (input.id && !existing)
    throw new EngineError("NOT_FOUND", { field: "id", detail: input.id });
  if (existing?.meta.seed)
    throw new EngineError("VALIDATION", {
      field: "id",
      detail: "seed rows are read-only",
    });

  const address = input.address.trim();
  const { body, id: _id, ...fields } = input;
  const base: Wallet = existing
    ? { ...existing.meta }
    : {
        id: newId("wallet"),
        schemaVersion: SCHEMA_VERSION,
        localNo: await vault.nextLocalNo("wallet"),
        chain: input.chain,
        network: "mainnet",
        address,
        addressNormalized: normalize(input.chain, address),
        addressType: "unknown",
        label: "",
        status: "active",
        risk: "medium",
        screening: { lastAt: null, result: "unscreened", vendor: null },
        seed: false,
        createdAt: now,
        updatedAt: now,
        updatedBy: vault.actor,
        rev: 1,
      };
  const meta: Wallet = walletSchema.parse({
    ...base,
    ...stripUndefined(fields),
    address,
    addressNormalized: normalize(fields.chain ?? base.chain, address),
    updatedAt: now,
    updatedBy: vault.actor,
    rev: existing ? existing.meta.rev + 1 : 1,
  });
  const nextBody = body ?? existing?.body ?? "";
  await vault.writeMarkdownRecord(
    vault.paths.walletMd(meta.id),
    meta,
    nextBody,
  );
  const rec: WalletRecord = { meta, body: nextBody };
  vault.state.wallets.set(meta.id, rec);
  await vault.audit(
    existing ? "wallet.updated" : "wallet.created",
    "wallet",
    meta.id,
    { rev: meta.rev, chain: meta.chain },
  );
  return rec;
}

/** Case-insensitive match key; never replaces the stored address. */
function normalize(chain: Wallet["chain"], address: string): string | null {
  if (chain === "ethereum") return address.toLowerCase();
  if (chain === "bitcoin" && /^(bc1|tb1)/i.test(address))
    return address.toLowerCase();
  return null;
}

export function findWalletByAddress(
  vault: Vault,
  chain: Wallet["chain"],
  address: string,
): WalletRecord | undefined {
  const trimmed = address.trim();
  const norm = normalize(chain, trimmed);
  for (const rec of vault.state.wallets.values()) {
    if (rec.meta.chain !== chain) continue;
    if (rec.meta.address === trimmed) return rec;
    if (norm && rec.meta.addressNormalized === norm) return rec;
  }
  return undefined;
}
