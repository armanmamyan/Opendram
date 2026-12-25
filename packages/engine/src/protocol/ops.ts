import type {
  Applicant,
  KycConfig,
  KycEvent,
  AuditEvent,
  CaseRecord,
  FileEntry,
  Naming,
  ProposalListItem,
  SubjectRecord,
  TransactionDraft,
  WalletRecord,
  Locale,
  AssetsConfig,
  RateEntry,
} from "../schema/index.ts";
import type { RateLookup, RatesToday } from "../vault/rates.ts";
import type { KytView } from "../vault/kyt.ts";
import type { TxOperationalState } from "../vault/tx-events.ts";
import type { TxEvent, CompanyAccount, LocalUser } from "../schema/index.ts";
import type { OrderListItem } from "../vault/orders.ts";
import type {
  OrderCreateInput,
  OrderUpdateInput,
  OrderRecord,
  OrderStatus,
} from "../schema/index.ts";
import type {
  RiskAssessmentItem,
  RiskFormListItem,
  RiskScore,
} from "../vault/risk.ts";
import type {
  RiskAnswer,
  RiskAssessment,
  RiskForm,
  RiskFormTarget,
} from "../schema/index.ts";
import type { KytSeverity } from "../schema/index.ts";
import type { SumsubKytResult, SumsubKytTxn } from "../kyc/sumsub.ts";
import type {
  PackCustomization,
  PackLabels,
  PackMetadata,
  PackOverride,
  PackResolved,
  PackWriteWarning,
} from "../schema/pack.ts";
import type {
  DossierInput,
  DossierResult,
  ExportResult,
  InstructionInput,
  InstructionResult,
  ExportScope,
} from "../exports/index.ts";
import type {
  CrossCheck,
  DashboardStats,
  SearchHit,
  SubjectGraph,
  WalletGraph,
} from "../vault/queries.ts";
import type { CaseListItem } from "../vault/cases.ts";
import type { SubjectListItem, SubjectListQuery } from "../vault/subjects.ts";
import type { TxListItem, TxListQuery } from "../vault/transactions.ts";
import type { CreateVaultInput, VaultStat } from "../vault/vault.ts";
import type { WalletListItem, WalletListQuery } from "../vault/wallets.ts";
import type { EngineFailure } from "./errors.ts";

/**
 * casp.engine.v1 — every op the UI, CLI and (later) MCP may call, with its
 * payload and result. Add here first, then implement in engine.ts.
 */
export interface Ops {
  "engine.version": {
    payload: void;
    result: { protocol: string; schemaVersion: number; engineVersion: string };
  };

  "vault.create": {
    payload: CreateVaultInput & { installSeed?: boolean };
    result: VaultStat;
  };
  "vault.open": { payload: { path: string }; result: VaultStat };
  "vault.close": { payload: void; result: { closed: boolean } };
  "vault.stat": { payload: void; result: VaultStat | null };
  "vault.recent": {
    payload: void;
    result: { path: string; displayName: string; lastOpenedAt: string }[];
  };
  /** Sets or replaces the local vault's account (name and desk role). */
  "vault.localUser.set": { payload: LocalUser; result: VaultStat };

  "org.update": {
    payload: {
      displayName?: string;
      legalName?: string;
      locale?: Locale;
      timezone?: string;
      naming?: Partial<Naming>;
      /** Printed on customer documents. "" clears a value. */
      address?: string;
      taxId?: string;
      registrationNumber?: string;
      phone?: string;
      email?: string;
      /** Replaces the whole list. A missing id is generated. */
      companyAccounts?: (Omit<CompanyAccount, "id"> & { id?: string })[];
    };
    result: VaultStat;
  };
  "naming.get": { payload: void; result: Naming };
  "assets.get": { payload: void; result: AssetsConfig };
  "tour.completed.set": {
    payload: { completed: boolean };
    result: { completed: boolean };
  };
  "interest.upgrade.set": {
    payload: { interested: boolean };
    result: { interested: boolean };
  };

  "subject.list": {
    payload: SubjectListQuery | void;
    result: SubjectListItem[];
  };
  "subject.get": {
    payload: { id: string };
    result: SubjectRecord & { summary: SubjectListItem };
  };
  "subject.upsert": {
    payload: { subject: unknown; expectedRevision?: number };
    /** `packWarnings` as on tx.post: returned, never stored. */
    result: SubjectRecord & { packWarnings?: PackWriteWarning[] };
  };
  "subject.delete": {
    payload: { id: string; hard?: boolean };
    result: { deleted: "soft" | "hard" };
  };
  "subject.attachFile": {
    payload: { subjectId: string; path: string; kind?: string; name?: string };
    result: FileEntry;
  };
  "subject.files.list": { payload: { subjectId: string }; result: FileEntry[] };
  "subject.files.remove": {
    payload: { subjectId: string; fileId: string };
    result: { removed: true };
  };
  "subject.files.path": {
    payload: { subjectId: string; fileId: string };
    result: { path: string };
  };

  "kyc.config.get": { payload: void; result: KycConfig };
  "kyc.config.setDefault": {
    payload: { method: "sumsub" | "manual" | "skip" };
    result: KycConfig;
  };
  "kyc.chain.verify": {
    payload: void;
    result: { ok: boolean; breakAt: string | null; length: number };
  };
  "kyc.history": { payload: { subjectId: string }; result: KycEvent[] };
  "applicant.list": { payload: { subjectId: string }; result: Applicant[] };
  "applicant.get": { payload: { id: string }; result: Applicant };
  /** Manual KYC: applicant.created (manual) + applicant.status_changed. */
  "applicant.manual": {
    payload: {
      subjectId: string;
      kycStatus?: "pending" | "need_docs" | "approved" | "rejected";
      amlStatus?: "unknown" | "clear" | "review" | "hit";
      docType?: string | null;
      docCountry?: string | null;
      docValidUntil?: string | null;
      nameOnDoc?: string | null;
      dobOnDoc?: string | null;
      reasonText?: string | null;
      actorRole?: string;
    };
    result: Applicant;
  };
  /** Compliance/owner only; reason required; person stays approved (overridden). */
  "applicant.override": {
    payload: {
      subjectId: string;
      reasonText: string;
      reasonCode?: "staff_review" | "cba_instruction" | "data_fix" | "other";
      actorRole?: string;
    };
    result: Applicant;
  };

  // Internal: only the desktop main process may call these (after Sumsub HTTP).
  "kyc.connection.save": {
    payload: {
      displayName: string;
      environment: "sandbox" | "production";
      levelName: string;
      tokenMasked: string;
      secretRef: string;
      defaultForNewUsers?: boolean;
      test: { ok: boolean; code: string | null };
      actorRole?: string;
    };
    result: KycConfig;
  };
  "kyc.connection.tested": {
    payload: { ok: boolean; code: string | null; actorRole?: string };
    result: KycConfig;
  };
  "kyc.connection.disable": {
    payload: { actorRole?: string } | void;
    result: KycConfig;
  };
  "applicant.sumsub.created": {
    payload: {
      subjectId: string;
      providerRef: string;
      externalUserId: string;
      actorRole?: string;
    };
    result: Applicant;
  };
  "applicant.link.record": {
    payload: {
      applicantId: string;
      linkUrl: string;
      expiresAt: string;
      ttlSec: number;
      actorRole?: string;
    };
    result: Applicant;
  };
  "applicant.fetch.record": {
    payload: { applicantId: string; result: unknown; actorRole?: string };
    result: Applicant;
  };

  "wallet.list": { payload: WalletListQuery | void; result: WalletListItem[] };
  "wallet.get": {
    payload: { id: string };
    result: WalletRecord & { summary: WalletListItem };
  };
  "wallet.upsert": {
    payload: { wallet: unknown; expectedRevision?: number };
    result: WalletRecord;
  };

  "link.subjectWallet.set": {
    payload: {
      subjectId: string;
      walletId: string;
      role?: string;
      from?: string | null;
    };
    result: unknown;
  };
  "link.subjectWallet.remove": {
    payload: { subjectId: string; walletId: string };
    result: { removed: boolean };
  };
  "link.subjectTx.set": {
    payload: { subjectId: string; txId: string; role?: string };
    result: unknown;
  };
  "link.subjectTx.remove": {
    payload: { subjectId: string; txId: string };
    result: { removed: boolean };
  };
  "link.walletTx.set": {
    payload: { walletId: string; txId: string; side?: string };
    result: unknown;
  };
  "link.walletTx.remove": {
    payload: { walletId: string; txId: string };
    result: { removed: boolean };
  };

  "tx.list": { payload: TxListQuery | void; result: TxListItem[] };
  "tx.get": {
    payload: { id: string };
    result: TxListItem | (TransactionDraft & { isDraft: true });
  };
  "tx.draft.list": { payload: void; result: TransactionDraft[] };
  "tx.draft.save": { payload: { tx: unknown }; result: TransactionDraft };
  "tx.draft.delete": { payload: { id: string }; result: { deleted: true } };
  "tx.post": {
    payload: ({ id: string } | { tx: unknown }) & { actorRole?: string };
    /** `packWarnings` is present only when the pack's soft checks found something. */
    result: TxListItem & { packWarnings?: PackWriteWarning[] };
  };
  "tx.void": { payload: { id: string; reason: string }; result: TxListItem };
  "tx.adjust": {
    payload: { id: string; changes: unknown; reason: string };
    result: TxListItem & { packWarnings?: PackWriteWarning[] };
  };
  "tx.chain.verify": {
    payload: void;
    result: { ok: boolean; breakAt: string | null; length: number };
  };
  /** Customer signed on/off on a posted row (transactions/events.jsonl). */
  "tx.signature.set": {
    payload: { txId: string; signed: boolean; actorRole?: string };
    result: TxOperationalState;
  };
  /** Settlement of one deal movement; void and replaced rows are refused. */
  "tx.settlement.update": {
    payload: {
      txId: string;
      movementId: string;
      status: "pending" | "settled" | "failed";
      transferRef?: string;
      note?: string;
      actorRole?: string;
    };
    result: TxOperationalState;
  };
  /** Record that a customer document was exported. */
  "tx.document.exported": {
    payload: { txId: string; language: Locale; actorRole?: string };
    result: TxOperationalState;
  };
  "tx.events.list": { payload: { txId: string }; result: TxEvent[] };
  "tx.events.chain.verify": {
    payload: void;
    result: { ok: boolean; breakAt: string | null; length: number };
  };

  "kyt.list": { payload: { txId: string }; result: KytView };
  "kyt.summary": { payload: void; result: Record<string, KytSeverity> };
  /** Manual factor, override (supersedesId) or withdrawal (removed). */
  "kyt.record": {
    payload: {
      txId: string;
      factor: string;
      category?: string;
      severity: KytSeverity;
      score?: number | null;
      decision?: "allow" | "hold" | "block" | null;
      note?: string;
      supersedesId?: string | null;
      removed?: boolean;
      actorRole?: string;
    };
    result: KytView;
  };
  "kyt.chain.verify": {
    payload: void;
    result: { ok: boolean; breakAt: string | null; length: number };
  };
  // Internal: main builds the Sumsub KYT request and records its outcome.
  "kyt.sumsub.payload": {
    payload: { txId: string };
    result: { applicantRef: string; body: SumsubKytTxn };
  };
  "kyt.sumsub.record": {
    payload: { txId: string; result: SumsubKytResult; actorRole?: string };
    result: KytView;
  };

  "riskForm.list": {
    payload: { appliesTo?: RiskFormTarget; includeArchived?: boolean } | void;
    result: RiskFormListItem[];
  };
  "riskForm.get": { payload: { id: string }; result: RiskFormListItem };
  /** Saving writes a new version; the previous one is kept. */
  "riskForm.save": { payload: { form: unknown }; result: RiskForm };
  "riskForm.setActive": {
    payload: { id: string; active: boolean };
    result: RiskForm;
  };
  /** Live score while the form is being filled (writes nothing). */
  "risk.score": {
    payload: { formId: string; answers: Record<string, RiskAnswer> };
    result: RiskScore;
  };
  "risk.prefill": {
    payload: { formId: string; targetKind: RiskFormTarget; targetId: string };
    result: Record<string, RiskAnswer>;
  };
  "risk.assess": {
    payload: {
      formId: string;
      targetKind: RiskFormTarget;
      targetId: string;
      answers: Record<string, RiskAnswer>;
      note?: string;
      actorRole?: string;
    };
    result: RiskAssessment;
  };
  "risk.assessments.list": {
    payload: { targetKind: RiskFormTarget; targetId: string };
    result: RiskAssessmentItem[];
  };
  "risk.apply": {
    payload: { assessmentId: string; actorRole?: string };
    result: RiskAssessment;
  };
  "risk.chain.verify": {
    payload: void;
    result: { ok: boolean; breakAt: string | null; length: number };
  };

  "rates.list": {
    payload: { from?: string; to?: string; asset?: string } | void;
    result: RateEntry[];
  };
  "rates.lookup": {
    payload: { date: string; asset: string };
    result: RateLookup;
  };
  "rates.today": { payload: void; result: RatesToday };
  "rates.record": {
    payload: { date: string; asset: string; rate: string; note?: string };
    result: RateEntry;
  };
  "rates.remove": {
    payload: { date: string; asset: string };
    result: { removed: boolean };
  };

  "order.queue": {
    payload: { subjectId?: string };
    result: {
      rows: OrderListItem[];
      operators: { id: string; name: string }[];
      me: string;
    };
  };
  "order.assign": {
    payload: { id: string; operatorId: string | null };
    result: OrderRecord;
  };
  "order.list": {
    payload: {
      status?: OrderStatus | "open" | "all";
      subjectId?: string;
    } | void;
    result: OrderListItem[];
  };
  "order.get": {
    payload: { id: string };
    result: OrderRecord & { summary: OrderListItem };
  };
  "order.create": { payload: OrderCreateInput; result: OrderRecord };
  "order.update": {
    payload: OrderUpdateInput;
    result: OrderRecord;
  };
  "order.transition": {
    payload: {
      id: string;
      status: OrderStatus;
      note?: string;
      fulfilmentTxId?: string | null;
    };
    result: OrderRecord;
  };
  "order.linkSourcing": {
    payload: { id: string; txId: string; note?: string };
    result: OrderRecord;
  };

  "case.list": {
    payload: { status?: string; subjectId?: string; txId?: string } | void;
    result: CaseListItem[];
  };
  "case.get": {
    payload: { id: string };
    result: CaseRecord & { summary: CaseListItem };
  };
  "case.upsert": {
    payload: { case: unknown; expectedRevision?: number };
    result: CaseRecord;
  };

  search: { payload: { q: string; limit?: number }; result: SearchHit[] };
  "graph.forSubject": { payload: { id: string }; result: SubjectGraph };
  "graph.forWallet": { payload: { id: string }; result: WalletGraph };
  "crosscheck.list": { payload: void; result: CrossCheck };
  "dashboard.stats": { payload: void; result: DashboardStats };

  "export.xlsx": { payload: { scope?: ExportScope }; result: ExportResult };
  "export.pdf": { payload: { scope?: ExportScope }; result: ExportResult };
  "export.md": { payload: { scope?: ExportScope }; result: ExportResult };
  /** One user's PDF dossier with selected photos embedded and PDFs appended. */
  "export.dossierPdf": { payload: DossierInput; result: DossierResult };
  "export.instructionPdf": {
    payload: InstructionInput;
    result: InstructionResult;
  };

  "seed.install": { payload: void; result: { installed: true } };
  "seed.remove": {
    payload: void;
    result: { removed: true; prunedLinks: number };
  };

  "audit.list": { payload: { limit?: number } | void; result: AuditEvent[] };

  "proposal.list": { payload: void; result: ProposalListItem[] };
  "proposal.apply": {
    payload: { file: string };
    result: { applied: true; op: string; file: string };
  };
  "proposal.dismiss": {
    payload: { file: string };
    result: { dismissed: true; file: string };
  };

  "hosted.linkStatus": {
    payload: void;
    result: { linked: boolean; orgId: string | null };
  };
  "pack.list": { payload: void; result: PackMetadata[] };
  "pack.get": { payload: void; result: PackResolved };
  "pack.set": { payload: { id: string }; result: PackResolved };
  "pack.override": {
    payload: { fields?: PackOverride["fields"]; labels?: PackLabels };
    result: PackResolved;
  };
  "pack.customize": {
    payload: PackCustomization;
    result: PackResolved;
  };
  "sync.status": { payload: void; result: { linked: false; queued: 0 } };
  "sync.push": { payload: void; result: { ok: false; code: "COMING_SOON" } };
  "sync.pull": { payload: void; result: { ok: false; code: "COMING_SOON" } };
}

export type OpName = keyof Ops;
export type OpPayload<K extends OpName> = Ops[K]["payload"];
export type OpResult<K extends OpName> = Ops[K]["result"];

export type EngineSuccess<T> = { ok: true; data: T };
export type EngineResult<T> = EngineSuccess<T> | EngineFailure;

export const OP_NAMES = [
  "engine.version",
  "vault.create",
  "vault.open",
  "vault.close",
  "vault.stat",
  "vault.recent",
  "vault.localUser.set",
  "org.update",
  "naming.get",
  "assets.get",
  "tour.completed.set",
  "interest.upgrade.set",
  "subject.list",
  "subject.get",
  "subject.upsert",
  "subject.delete",
  "subject.attachFile",
  "subject.files.list",
  "subject.files.remove",
  "subject.files.path",
  "kyc.config.get",
  "kyc.config.setDefault",
  "kyc.chain.verify",
  "kyc.history",
  "applicant.list",
  "applicant.get",
  "applicant.manual",
  "applicant.override",
  "kyc.connection.save",
  "kyc.connection.tested",
  "kyc.connection.disable",
  "applicant.sumsub.created",
  "applicant.link.record",
  "applicant.fetch.record",
  "wallet.list",
  "wallet.get",
  "wallet.upsert",
  "link.subjectWallet.set",
  "link.subjectWallet.remove",
  "link.subjectTx.set",
  "link.subjectTx.remove",
  "link.walletTx.set",
  "link.walletTx.remove",
  "tx.list",
  "tx.get",
  "tx.draft.list",
  "tx.draft.save",
  "tx.draft.delete",
  "tx.post",
  "tx.void",
  "tx.adjust",
  "tx.chain.verify",
  "tx.signature.set",
  "tx.settlement.update",
  "tx.document.exported",
  "tx.events.list",
  "tx.events.chain.verify",
  "kyt.list",
  "kyt.summary",
  "kyt.record",
  "kyt.chain.verify",
  "kyt.sumsub.payload",
  "kyt.sumsub.record",
  "riskForm.list",
  "riskForm.get",
  "riskForm.save",
  "riskForm.setActive",
  "risk.score",
  "risk.prefill",
  "risk.assess",
  "risk.assessments.list",
  "risk.apply",
  "risk.chain.verify",
  "rates.list",
  "rates.lookup",
  "rates.today",
  "rates.record",
  "rates.remove",
  "order.queue",
  "order.assign",
  "order.list",
  "order.get",
  "order.create",
  "order.update",
  "order.transition",
  "order.linkSourcing",
  "case.list",
  "case.get",
  "case.upsert",
  "search",
  "graph.forSubject",
  "graph.forWallet",
  "crosscheck.list",
  "dashboard.stats",
  "export.xlsx",
  "export.pdf",
  "export.md",
  "export.dossierPdf",
  "export.instructionPdf",
  "seed.install",
  "seed.remove",
  "audit.list",
  "proposal.list",
  "proposal.apply",
  "proposal.dismiss",
  "hosted.linkStatus",
  "pack.list",
  "pack.get",
  "pack.set",
  "pack.override",
  "pack.customize",
  "sync.status",
  "sync.push",
  "sync.pull",
] as const satisfies readonly OpName[];

/** Ops that change files; the host may use this to refresh views. */
export const MUTATING_OPS = new Set<OpName>([
  "vault.create",
  "vault.open",
  "vault.close",
  "vault.localUser.set",
  "org.update",
  "tour.completed.set",
  "interest.upgrade.set",
  "subject.upsert",
  "subject.delete",
  "subject.attachFile",
  "subject.files.remove",
  "kyc.config.setDefault",
  "applicant.manual",
  "applicant.override",
  "kyc.connection.save",
  "kyc.connection.tested",
  "kyc.connection.disable",
  "applicant.sumsub.created",
  "applicant.link.record",
  "applicant.fetch.record",
  "wallet.upsert",
  "link.subjectWallet.set",
  "link.subjectWallet.remove",
  "link.subjectTx.set",
  "link.subjectTx.remove",
  "link.walletTx.set",
  "link.walletTx.remove",
  "tx.draft.save",
  "tx.draft.delete",
  "tx.post",
  "tx.void",
  "tx.adjust",
  "tx.signature.set",
  "tx.settlement.update",
  "tx.document.exported",
  "order.assign",
  "order.create",
  "order.update",
  "order.transition",
  "order.linkSourcing",
  "kyt.record",
  "kyt.sumsub.record",
  "riskForm.save",
  "riskForm.setActive",
  "risk.assess",
  "risk.apply",
  "rates.record",
  "rates.remove",
  "case.upsert",
  "export.xlsx",
  "export.pdf",
  "export.md",
  "export.dossierPdf",
  "export.instructionPdf",
  "seed.install",
  "seed.remove",
  "proposal.apply",
  "proposal.dismiss",
  "pack.set",
  "pack.override",
  "pack.customize",
]);

/**
 * Ops that record provider outcomes. The desktop renderer must never call
 * them directly (it would let the UI forge a Sumsub decision); the main
 * process calls them after the signed HTTP round-trip.
 */
export const INTERNAL_OPS = new Set<OpName>([
  "kyc.connection.save",
  "kyc.connection.tested",
  "kyc.connection.disable",
  "applicant.sumsub.created",
  "applicant.link.record",
  "applicant.fetch.record",
  "kyt.sumsub.payload",
  "kyt.sumsub.record",
]);

/** Ops whose payload carries the desk role; the host stamps it from settings. */
export const ROLE_STAMPED_OPS = new Set<OpName>([
  "applicant.manual",
  "applicant.override",
  "tx.post",
  "tx.signature.set",
  "tx.settlement.update",
  "tx.document.exported",
  "export.instructionPdf",
  "kyt.record",
  "risk.assess",
  "risk.apply",
  ...INTERNAL_OPS,
]);
