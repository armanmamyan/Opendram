import { z } from "zod";
import type { Subject, Transaction } from "../schema/index.ts";
import { listTransactions, type TxListItem } from "../vault/transactions.ts";
import type {
  Applicant,
  OrderMeta,
  KytEntry,
  RiskAssessment,
} from "../schema/index.ts";
import { listKyt } from "../vault/kyt.ts";
import { listSubjects, type SubjectListItem } from "../vault/subjects.ts";
import { listWallets, type WalletListItem } from "../vault/wallets.ts";
import type { Vault } from "../vault/vault.ts";
import type {
  SubjectTxLink,
  SubjectWalletLink,
  WalletTxLink,
} from "../schema/index.ts";
import {
  buildManifest,
  decorateSubjectCba,
  decorateTxCba,
  decorateWalletCba,
  type CbaManifest,
  type CbaSubjectFields,
  type CbaTxFields,
  type CbaWalletFields,
} from "./cba.ts";

export const exportScopeSchema = z.object({
  from: z.string().optional(),
  to: z.string().optional(),
  subjectId: z.string().optional(),
  /** Export just these transactions (with their users, wallets and links). */
  txIds: z.array(z.string()).min(1).optional(),
  includeSeed: z.boolean().default(false),
});
/** What callers send (includeSeed optional). */
export type ExportScope = z.input<typeof exportScopeSchema>;
/** What the exporters work with after defaults are applied. */
export type ResolvedExportScope = z.output<typeof exportScopeSchema>;

/** Export rows carry the CBA presentation fields next to the vault values. */
export type ExportSubject = SubjectListItem & CbaSubjectFields;
export type ExportWallet = WalletListItem & CbaWalletFields;
export type ExportTx = TxListItem & CbaTxFields;

export interface ExportDataset {
  scope: ResolvedExportScope;
  generatedAt: string;
  /** §0.6 — UTC ISO-8601 with milliseconds, the regulator-facing clock. */
  generatedAtUtc: string;
  org: { displayName: string; legalName: string };
  /** §14 provenance block, identical across all three formats. */
  manifest: CbaManifest;
  subjects: ExportSubject[];
  /** Directional §6 applicants for the exported subjects (no raw provider data). */
  applicants: Applicant[];
  wallets: ExportWallet[];
  transactions: ExportTx[];
  subjectWallets: SubjectWalletLink[];
  subjectTxs: SubjectTxLink[];
  walletTxs: WalletTxLink[];
  /** KYT risk factors in force for the exported transactions. */
  kyt: KytEntry[];
  /** Filled risk forms for the exported users and transactions. */
  riskAssessments: RiskAssessment[];
  /** Client pre-orders for the exported users (or touching the exported txs). */
  orders: OrderMeta[];
}

/** One dataset feeds all three formats so they always agree. */
export function collect(
  vault: Vault,
  scope: ResolvedExportScope,
): ExportDataset {
  const picked = scope.txIds ? new Set(scope.txIds) : null;
  // A picked transaction is exported even when it is a sample row.
  const txs = listTransactions(vault, {
    from: scope.from,
    to: scope.to,
    subjectId: scope.subjectId,
    status: "all",
  }).filter(
    (t) =>
      t.status !== "draft" &&
      (picked ? picked.has(t.id) : scope.includeSeed || !t.seed),
  );
  const txIds = new Set(txs.map((t) => t.id));

  // A transaction scope pulls in the users it names or is linked to.
  const txSubjectIds = new Set<string>();
  if (picked) {
    for (const t of txs) {
      if (t.primarySubjectId) txSubjectIds.add(t.primarySubjectId);
      if (t.counterpartySubjectId) txSubjectIds.add(t.counterpartySubjectId);
    }
    for (const l of vault.state.subjectTxs.values())
      if (txIds.has(l.txId)) txSubjectIds.add(l.subjectId);
  }
  let subjects = listSubjects(vault, {
    status: "all",
    includeDeleted: true,
  }).filter((s) =>
    picked ? txSubjectIds.has(s.id) : scope.includeSeed || !s.seed,
  );
  if (scope.subjectId)
    subjects = subjects.filter((s) => s.id === scope.subjectId);

  const subjectIds = new Set(subjects.map((s) => s.id));
  const narrowed = Boolean(scope.subjectId || picked);
  const subjectWallets = [...vault.state.subjectWallets.values()].filter(
    (l) =>
      (picked || scope.includeSeed || !l.seed) &&
      (!narrowed || subjectIds.has(l.subjectId)) &&
      (!picked ||
        txs.some(
          (t) => t.fromWalletId === l.walletId || t.toWalletId === l.walletId,
        )),
  );
  const walletIds = new Set(subjectWallets.map((l) => l.walletId));
  for (const t of txs) {
    if (t.fromWalletId) walletIds.add(t.fromWalletId);
    if (t.toWalletId) walletIds.add(t.toWalletId);
  }
  let wallets = listWallets(vault).filter((w) =>
    picked ? walletIds.has(w.id) : scope.includeSeed || !w.seed,
  );
  if (narrowed) wallets = wallets.filter((w) => walletIds.has(w.id));

  const subjectTxs = [...vault.state.subjectTxs.values()].filter(
    (l) =>
      txIds.has(l.txId) &&
      (picked || scope.includeSeed || !l.seed) &&
      (!narrowed || subjectIds.has(l.subjectId)),
  );
  const walletTxs = [...vault.state.walletTxs.values()].filter(
    (l) => txIds.has(l.txId) && (picked || scope.includeSeed || !l.seed),
  );
  const kyt = txs.flatMap((t) => listKyt(vault, t.id).rows);
  const riskAssessments = vault.state.riskAssessments.filter(
    (r) =>
      r.kind === "assessment" &&
      (r.targetKind === "subject"
        ? subjectIds.has(r.targetId)
        : txIds.has(r.targetId)),
  );
  const counts = {
    subjects: subjects.length,
    wallets: wallets.length,
    transactions: txs.length,
    links: subjectWallets.length + subjectTxs.length + walletTxs.length,
  };
  const generatedAtUtc = new Date().toISOString();

  return {
    scope,
    generatedAt: vault.now(),
    generatedAtUtc,
    org: { ...vault.config.org },
    manifest: buildManifest(vault, scope, generatedAtUtc, counts, txs),
    subjects: subjects.map((s) => decorateSubjectCba(s)),
    applicants: [...vault.state.applicants.values()].filter((a) =>
      subjectIds.has(a.customerId),
    ),
    wallets: wallets.map((w) => decorateWalletCba(w)),
    transactions: txs.map((t) => decorateTxCba(t, vault.state.assets)),
    subjectWallets,
    subjectTxs,
    walletTxs,
    kyt,
    riskAssessments,
    orders: [...vault.state.orders.values()]
      .map((o) => o.meta)
      .filter((o) =>
        picked
          ? o.sourcingTxIds.some((id) => txIds.has(id)) ||
            (o.fulfilmentTxId !== null && txIds.has(o.fulfilmentTxId))
          : (scope.includeSeed || !o.seed) &&
            (!scope.subjectId || o.subjectId === scope.subjectId),
      ),
  };
}

export function stamp(iso: string): string {
  return iso
    .slice(0, 19)
    .replace(/[-:T]/g, "")
    .replace(/(\d{8})(\d{6})/, "$1-$2");
}

export type { Subject, Transaction };
