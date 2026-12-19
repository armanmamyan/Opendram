import type {
  AuditEvent,
  KycStatus,
  SubjectWalletLink,
} from "../schema/index.ts";
import { EngineError } from "../protocol/errors.ts";
import {
  decorateTx,
  listTransactions,
  shortAddress,
  type TxListItem,
} from "./transactions.ts";
import {
  decorate as decorateSubject,
  type SubjectListItem,
} from "./subjects.ts";
import { decorateWallet, type WalletListItem } from "./wallets.ts";
import type { Vault } from "./vault.ts";

export interface SearchHit {
  type: "subject" | "wallet" | "tx" | "case";
  id: string;
  localNo: number;
  title: string;
  subtitle: string;
}

export function search(vault: Vault, q: string, limit = 20): SearchHit[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  const hits: SearchHit[] = [];
  for (const rec of vault.state.subjects.values()) {
    const m = rec.meta;
    if (m.deletedAt) continue;
    if (
      [
        m.displayName,
        m.legalName,
        m.email,
        m.phone,
        m.docNumber,
        `#${m.localNo}`,
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    )
      hits.push({
        type: "subject",
        id: m.id,
        localNo: m.localNo,
        title: m.displayName,
        subtitle: `${m.kind} · ${m.kycStatus}`,
      });
  }
  for (const rec of vault.state.wallets.values()) {
    const m = rec.meta;
    if (
      [m.address, m.label, m.chain, `#${m.localNo}`]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    )
      hits.push({
        type: "wallet",
        id: m.id,
        localNo: m.localNo,
        title: m.label || shortAddress(m.address),
        subtitle: `${m.chain} · ${m.address}`,
      });
  }
  for (const tx of vault.state.txs.values()) {
    if (
      [tx.id, tx.txRef, tx.note, tx.asset, `#${tx.localNo}`]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    ) {
      const d = decorateTx(vault, tx);
      hits.push({
        type: "tx",
        id: tx.id,
        localNo: tx.localNo,
        title: `${tx.direction} ${tx.qty} ${tx.asset}`,
        subtitle: d.primarySubjectName ?? tx.bookedAt,
      });
    }
  }
  for (const rec of vault.state.cases.values()) {
    const m = rec.meta;
    if (
      [m.title, m.kind, `#${m.localNo}`]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    )
      hits.push({
        type: "case",
        id: m.id,
        localNo: m.localNo,
        title: m.title,
        subtitle: `${m.kind} · ${m.status}`,
      });
  }
  return hits.slice(0, limit);
}

export interface SubjectGraph {
  subject: SubjectListItem;
  wallets: (WalletListItem & { link: SubjectWalletLink })[];
  transactions: TxListItem[];
}

export function graphForSubject(vault: Vault, id: string): SubjectGraph {
  const rec = vault.state.subjects.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  const wallets: SubjectGraph["wallets"] = [];
  for (const link of vault.state.subjectWallets.values()) {
    if (link.subjectId !== id) continue;
    const w = vault.state.wallets.get(link.walletId);
    if (w) wallets.push({ ...decorateWallet(vault, w), link });
  }
  return {
    subject: decorateSubject(vault, rec),
    wallets,
    transactions: listTransactions(vault, { subjectId: id, status: "all" }),
  };
}

export interface WalletGraph {
  wallet: WalletListItem;
  subjects: (SubjectListItem & { link: SubjectWalletLink })[];
  transactions: TxListItem[];
}

export function graphForWallet(vault: Vault, id: string): WalletGraph {
  const rec = vault.state.wallets.get(id);
  if (!rec) throw new EngineError("NOT_FOUND", { field: "id", detail: id });
  const subjects: WalletGraph["subjects"] = [];
  for (const link of vault.state.subjectWallets.values()) {
    if (link.walletId !== id) continue;
    const s = vault.state.subjects.get(link.subjectId);
    if (s) subjects.push({ ...decorateSubject(vault, s), link });
  }
  return {
    wallet: decorateWallet(vault, rec),
    subjects,
    transactions: listTransactions(vault, { walletId: id, status: "all" }),
  };
}

/** No KYC under way: nothing collected yet (or only a link sent). */
const KYC_NOT_STARTED: readonly KycStatus[] = ["not_started", "link_issued"];
/** Needs staff attention: not started, stuck, refused or lapsed. */
const KYC_INCOMPLETE: readonly KycStatus[] = [
  "not_started",
  "link_issued",
  "need_docs",
  "rejected",
  "expired",
];

export interface CrossCheck {
  subjectsMissingKyc: SubjectListItem[];
  orphanWallets: WalletListItem[];
  txWithoutSubject: TxListItem[];
  onChainTxWithoutWallet: TxListItem[];
}

/** The four orphan lists from the spec. Each row has a "Fix" in the UI. */
export function crossCheck(vault: Vault): CrossCheck {
  const s = vault.state;
  const postedBySubject = new Map<string, number>();
  for (const l of s.subjectTxs.values()) {
    if (s.txs.get(l.txId)?.status !== "posted") continue;
    postedBySubject.set(
      l.subjectId,
      (postedBySubject.get(l.subjectId) ?? 0) + 1,
    );
  }
  const subjectsMissingKyc: SubjectListItem[] = [];
  for (const rec of s.subjects.values()) {
    if (rec.meta.deletedAt) continue;
    if (
      KYC_NOT_STARTED.includes(rec.meta.kycStatus) &&
      (postedBySubject.get(rec.meta.id) ?? 0) > 0
    )
      subjectsMissingKyc.push(decorateSubject(vault, rec));
  }
  const orphanWallets: WalletListItem[] = [];
  for (const rec of s.wallets.values()) {
    const item = decorateWallet(vault, rec);
    if (item.owner === "unassigned") orphanWallets.push(item);
  }
  const txWithoutSubject: TxListItem[] = [];
  const onChainTxWithoutWallet: TxListItem[] = [];
  for (const tx of s.txs.values()) {
    if (tx.status !== "posted") continue;
    const hasSubject =
      tx.primarySubjectId !== null ||
      [...s.subjectTxs.values()].some((l) => l.txId === tx.id);
    if (!hasSubject && tx.kind !== "internal")
      txWithoutSubject.push(decorateTx(vault, tx));
    const hasWallet =
      tx.fromWalletId !== null ||
      tx.toWalletId !== null ||
      [...s.walletTxs.values()].some((l) => l.txId === tx.id);
    if (tx.onChain && !hasWallet)
      onChainTxWithoutWallet.push(decorateTx(vault, tx));
  }
  return {
    subjectsMissingKyc,
    orphanWallets,
    txWithoutSubject,
    onChainTxWithoutWallet,
  };
}

export interface DashboardStats {
  subjects: number;
  incompleteKyc: number;
  txThisMonth: number;
  unlinkedWallets: number;
  drafts: number;
  openCases: number;
  recent: AuditEvent[];
}

export async function dashboard(vault: Vault): Promise<DashboardStats> {
  const s = vault.state;
  const month = vault.now().slice(0, 7);
  let subjects = 0;
  let incompleteKyc = 0;
  for (const rec of s.subjects.values()) {
    if (rec.meta.deletedAt) continue;
    subjects++;
    if (KYC_INCOMPLETE.includes(rec.meta.kycStatus)) incompleteKyc++;
  }
  let txThisMonth = 0;
  for (const tx of s.txs.values())
    if (tx.status === "posted" && tx.bookedAt.startsWith(month)) txThisMonth++;
  const linked = new Set([...s.subjectWallets.values()].map((l) => l.walletId));
  let unlinkedWallets = 0;
  for (const [id, w] of s.wallets)
    if (!w.meta.organization && !linked.has(id)) unlinkedWallets++;
  let openCases = 0;
  for (const c of s.cases.values())
    if (c.meta.status === "open" || c.meta.status === "in_review") openCases++;
  return {
    subjects,
    incompleteKyc,
    txThisMonth,
    unlinkedWallets,
    drafts: s.drafts.size,
    openCases,
    recent: await vault.auditList(12),
  };
}
