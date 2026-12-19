import { z } from "zod";
import {
  SUBJECT_TX_ROLES,
  SUBJECT_WALLET_ROLES,
  WALLET_TX_SIDES,
  type SubjectTxLink,
  type SubjectWalletLink,
  type WalletTxLink,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import { newId } from "./ids.ts";
import { appendJsonl } from "./jsonl.ts";
import { isoDateOnly } from "./time.ts";
import { validate } from "./validate.ts";
import type { Vault } from "./vault.ts";

export const subjectWalletSetSchema = z.object({
  subjectId: z.string().min(1),
  walletId: z.string().min(1),
  role: z.enum(SUBJECT_WALLET_ROLES).default("owner"),
  from: z.string().nullable().optional(),
});

/** Attach a wallet to a subject. A wallet with ≥2 subjects is flagged shared on all its links. */
export async function setSubjectWallet(
  vault: Vault,
  raw: unknown,
  opts: { silent?: boolean } = {},
): Promise<SubjectWalletLink> {
  vault.assertWritable();
  const input = validate(subjectWalletSetSchema, raw);
  requireSubject(vault, input.subjectId);
  requireWallet(vault, input.walletId);
  if (vault.state.wallets.get(input.walletId)?.meta.organization)
    throw new EngineError("WALLET_IS_ORGANIZATION", { field: "walletId" });
  const existing = [...vault.state.subjectWallets.values()].find(
    (l) => l.subjectId === input.subjectId && l.walletId === input.walletId,
  );
  if (existing) {
    if (existing.role === input.role) return existing;
    const updated: SubjectWalletLink = {
      ...existing,
      role: input.role,
      rev: existing.rev + 1,
    };
    await appendJsonl(vault.paths.subjectWalletsJsonl, updated);
    vault.state.subjectWallets.set(updated.id, updated);
    return updated;
  }
  const others = [...vault.state.subjectWallets.values()].filter(
    (l) => l.walletId === input.walletId,
  );
  const shared = others.length > 0;
  const link: SubjectWalletLink = {
    id: newId("link"),
    rev: 1,
    removed: false,
    seed: false,
    subjectId: input.subjectId,
    walletId: input.walletId,
    role: input.role,
    shared,
    from: input.from ?? isoDateOnly(vault.now()),
    to: null,
  };
  await appendJsonl(vault.paths.subjectWalletsJsonl, link);
  vault.state.subjectWallets.set(link.id, link);
  if (shared) {
    for (const other of others) {
      if (other.shared || other.seed) continue;
      const flagged: SubjectWalletLink = {
        ...other,
        shared: true,
        rev: other.rev + 1,
      };
      await appendJsonl(vault.paths.subjectWalletsJsonl, flagged);
      vault.state.subjectWallets.set(flagged.id, flagged);
    }
  }
  if (!opts.silent)
    await vault.audit("link.subject_wallet.set", "wallet", input.walletId, {
      subjectId: input.subjectId,
      role: input.role,
      shared,
    });
  return link;
}

export async function removeSubjectWallet(
  vault: Vault,
  raw: unknown,
): Promise<{ removed: boolean }> {
  vault.assertWritable();
  const input = validate(
    z.object({ subjectId: z.string().min(1), walletId: z.string().min(1) }),
    raw,
  );
  const existing = [...vault.state.subjectWallets.values()].find(
    (l) => l.subjectId === input.subjectId && l.walletId === input.walletId,
  );
  if (!existing) return { removed: false };
  if (existing.seed)
    throw new EngineError("VALIDATION", {
      field: "walletId",
      detail: "seed links are read-only",
    });
  const tomb: SubjectWalletLink = {
    ...existing,
    removed: true,
    to: isoDateOnly(vault.now()),
    rev: existing.rev + 1,
  };
  await appendJsonl(vault.paths.subjectWalletsJsonl, tomb);
  vault.state.subjectWallets.delete(existing.id);
  await vault.audit("link.subject_wallet.removed", "wallet", input.walletId, {
    subjectId: input.subjectId,
  });
  return { removed: true };
}

export const subjectTxSetSchema = z.object({
  subjectId: z.string().min(1),
  txId: z.string().min(1),
  role: z.enum(SUBJECT_TX_ROLES).default("customer"),
});

export async function setSubjectTx(
  vault: Vault,
  raw: unknown,
  opts: { silent?: boolean } = {},
): Promise<SubjectTxLink> {
  vault.assertWritable();
  const input = validate(subjectTxSetSchema, raw);
  requireSubject(vault, input.subjectId);
  requireTx(vault, input.txId);
  const existing = [...vault.state.subjectTxs.values()].find(
    (l) => l.subjectId === input.subjectId && l.txId === input.txId,
  );
  if (existing) return existing;
  const link: SubjectTxLink = {
    id: newId("link"),
    rev: 1,
    removed: false,
    seed: false,
    ...input,
  };
  await appendJsonl(vault.paths.subjectTxJsonl, link);
  vault.state.subjectTxs.set(link.id, link);
  if (!opts.silent)
    await vault.audit("link.subject_tx.set", "tx", input.txId, {
      subjectId: input.subjectId,
      role: input.role,
    });
  return link;
}

export async function removeSubjectTx(
  vault: Vault,
  raw: unknown,
): Promise<{ removed: boolean }> {
  vault.assertWritable();
  const input = validate(
    z.object({ subjectId: z.string().min(1), txId: z.string().min(1) }),
    raw,
  );
  const existing = [...vault.state.subjectTxs.values()].find(
    (l) => l.subjectId === input.subjectId && l.txId === input.txId,
  );
  if (!existing) return { removed: false };
  if (existing.seed)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "seed links are read-only",
    });
  await appendJsonl(vault.paths.subjectTxJsonl, {
    ...existing,
    removed: true,
    rev: existing.rev + 1,
  });
  vault.state.subjectTxs.delete(existing.id);
  await vault.audit("link.subject_tx.removed", "tx", input.txId, {
    subjectId: input.subjectId,
  });
  return { removed: true };
}

export const walletTxSetSchema = z.object({
  walletId: z.string().min(1),
  txId: z.string().min(1),
  side: z.enum(WALLET_TX_SIDES).default("related"),
});

export async function setWalletTx(
  vault: Vault,
  raw: unknown,
  opts: { silent?: boolean } = {},
): Promise<WalletTxLink> {
  vault.assertWritable();
  const input = validate(walletTxSetSchema, raw);
  requireWallet(vault, input.walletId);
  requireTx(vault, input.txId);
  const existing = [...vault.state.walletTxs.values()].find(
    (l) => l.walletId === input.walletId && l.txId === input.txId,
  );
  if (existing) {
    if (existing.side === input.side) return existing;
    const updated: WalletTxLink = {
      ...existing,
      side: input.side,
      rev: existing.rev + 1,
    };
    await appendJsonl(vault.paths.walletTxJsonl, updated);
    vault.state.walletTxs.set(updated.id, updated);
    return updated;
  }
  const link: WalletTxLink = {
    id: newId("link"),
    rev: 1,
    removed: false,
    seed: false,
    ...input,
  };
  await appendJsonl(vault.paths.walletTxJsonl, link);
  vault.state.walletTxs.set(link.id, link);
  if (!opts.silent)
    await vault.audit("link.wallet_tx.set", "tx", input.txId, {
      walletId: input.walletId,
      side: input.side,
    });
  return link;
}

export async function removeWalletTx(
  vault: Vault,
  raw: unknown,
): Promise<{ removed: boolean }> {
  vault.assertWritable();
  const input = validate(
    z.object({ walletId: z.string().min(1), txId: z.string().min(1) }),
    raw,
  );
  const existing = [...vault.state.walletTxs.values()].find(
    (l) => l.walletId === input.walletId && l.txId === input.txId,
  );
  if (!existing) return { removed: false };
  if (existing.seed)
    throw new EngineError("VALIDATION", {
      field: "txId",
      detail: "seed links are read-only",
    });
  await appendJsonl(vault.paths.walletTxJsonl, {
    ...existing,
    removed: true,
    rev: existing.rev + 1,
  });
  vault.state.walletTxs.delete(existing.id);
  await vault.audit("link.wallet_tx.removed", "tx", input.txId, {
    walletId: input.walletId,
  });
  return { removed: true };
}

function requireSubject(vault: Vault, id: string) {
  if (!vault.state.subjects.has(id))
    throw new EngineError("NOT_FOUND", { field: "subjectId", detail: id });
}
function requireWallet(vault: Vault, id: string) {
  if (!vault.state.wallets.has(id))
    throw new EngineError("NOT_FOUND", { field: "walletId", detail: id });
}
function requireTx(vault: Vault, id: string) {
  if (!vault.state.txs.has(id))
    throw new EngineError("NOT_FOUND", { field: "txId", detail: id });
}
