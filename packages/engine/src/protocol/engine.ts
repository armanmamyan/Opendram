import { PROTOCOL_VERSION, SCHEMA_VERSION } from "../schema/enums.ts";
import {
  exportDossierPdf,
  exportInstructionPdf,
  exportMarkdown,
  exportPdf,
  exportXlsx,
} from "../exports/index.ts";
import { installSeed, removeSeed } from "../seed/install.ts";
import { getCase, listCases, upsertCase } from "../vault/cases.ts";
import { attachFile, filePath, listFiles, removeFile } from "../vault/files.ts";
import {
  removeSubjectTx,
  removeSubjectWallet,
  removeWalletTx,
  setSubjectTx,
  setSubjectWallet,
  setWalletTx,
} from "../vault/links.ts";
import {
  crossCheck,
  dashboard,
  graphForSubject,
  graphForWallet,
  search,
} from "../vault/queries.ts";
import {
  deleteSubject,
  getSubject,
  listSubjects,
  upsertSubject,
} from "../vault/subjects.ts";
import {
  adjustTransaction,
  deleteDraft,
  getTransaction,
  listDrafts,
  listTransactions,
  postTransaction,
  saveDraft,
  verifyChain,
  voidTransaction,
} from "../vault/transactions.ts";
import {
  assignOrder,
  createOrder,
  getOrder,
  linkSourcingTx,
  listOrders,
  transitionOrder,
  updateOrder,
} from "../vault/orders.ts";
import {
  listTxEvents,
  recordTxDocumentExport,
  setTxSignature,
  updateTxSettlement,
  verifyTxEventsChain,
} from "../vault/tx-events.ts";
import {
  kytSubmitPayload,
  kytSummary,
  listKyt,
  recordKyt,
  recordSumsubKyt,
  verifyKytChain,
} from "../vault/kyt.ts";
import {
  applyRiskAssessment,
  assessRisk,
  getRiskForm,
  listRiskAssessments,
  listRiskForms,
  prefillRiskForm,
  saveRiskForm,
  scoreRiskForm,
  setRiskFormActive,
  verifyRiskChain,
} from "../vault/risk.ts";
import {
  listRates,
  lookupRate,
  ratesToday,
  recordRate,
  removeRate,
} from "../vault/rates.ts";
import { Vault } from "../vault/vault.ts";
import { getWallet, listWallets, upsertWallet } from "../vault/wallets.ts";
import {
  disableConnection,
  getApplicant,
  getKycConfig,
  kycHistory,
  listApplicants,
  overrideKyc,
  recordConnectionTest,
  recordFetch,
  recordLink,
  recordManualKyc,
  recordSumsubApplicant,
  saveConnection,
  setDefaultMethod,
  verifyKycChain,
} from "../vault/kyc.ts";
import { listShippedPacks } from "../vault/packs.ts";
import {
  archiveProposal,
  listProposals,
  readProposal,
  wrapProposalPayload,
} from "../vault/proposals.ts";
import { EngineError } from "./errors.ts";
import {
  MUTATING_OPS,
  OP_NAMES,
  type EngineResult,
  type OpName,
  type OpPayload,
  type OpResult,
} from "./ops.ts";

export const ENGINE_VERSION = "0.1.0";

export interface EngineOptions {
  /** Who is writing: shows up as updatedBy / audit actor. Never PII in v1. */
  actor?: string;
  /** Called after any mutating op so a host can refresh views. */
  onChange?: (op: OpName) => void;
  /** Persisted list of recent vaults (host-provided store). */
  recents?: {
    list: () => Promise<
      { path: string; displayName: string; lastOpenedAt: string }[]
    >;
    touch: (entry: {
      path: string;
      displayName: string;
      lastOpenedAt: string;
    }) => Promise<void>;
  };
}

/**
 * The engine owns at most one open vault and dispatches typed ops. All three
 * front doors (Electron IPC, CLI, tests) go through `invoke`, so behaviour is
 * identical everywhere and files come out byte-for-byte the same.
 */
export class Engine {
  private vault: Vault | null = null;
  private readonly options: EngineOptions;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(options: EngineOptions = {}) {
    this.options = options;
  }

  get current(): Vault | null {
    return this.vault;
  }

  /** Ops run one at a time; the vault is a single-writer folder. */
  invoke<K extends OpName>(
    op: K,
    payload: OpPayload<K>,
  ): Promise<EngineResult<OpResult<K>>> {
    const run = this.queue.then(async () => {
      try {
        const data = await this.dispatch(op, payload);
        if (MUTATING_OPS.has(op)) this.options.onChange?.(op);
        return { ok: true as const, data };
      } catch (err) {
        return EngineError.fromUnknown(err).toFailure();
      }
    });
    this.queue = run.catch(() => undefined);
    return run as Promise<EngineResult<OpResult<K>>>;
  }

  /** Like invoke, but throws EngineError instead of returning a failure. */
  async call<K extends OpName>(
    op: K,
    payload: OpPayload<K>,
  ): Promise<OpResult<K>> {
    const res = await this.invoke(op, payload);
    if (res.ok) return res.data;
    throw new EngineError(res.code, { field: res.field, detail: res.detail });
  }

  async close(): Promise<void> {
    if (this.vault) await this.vault.close();
    this.vault = null;
  }

  private need(): Vault {
    if (!this.vault) throw new EngineError("VAULT_NOT_OPEN");
    return this.vault;
  }

  private async dispatch<K extends OpName>(
    op: K,
    payload: OpPayload<K>,
  ): Promise<OpResult<K>> {
    const p = payload as never;
    const r = <T>(v: T) => v as OpResult<K>;
    switch (op) {
      case "engine.version":
        return r({
          protocol: PROTOCOL_VERSION,
          schemaVersion: SCHEMA_VERSION,
          engineVersion: ENGINE_VERSION,
        });

      case "vault.create": {
        const input = p as OpPayload<"vault.create">;
        if (this.vault) await this.vault.close();
        this.vault = await Vault.create(input, this.options.actor);
        if (input.installSeed) await installSeed(this.vault);
        await this.touchRecent();
        return r(this.vault.stat());
      }
      case "vault.open": {
        const { path } = p as OpPayload<"vault.open">;
        if (this.vault) await this.vault.close();
        this.vault = null;
        this.vault = await Vault.open(path, this.options.actor);
        await this.touchRecent();
        return r(this.vault.stat());
      }
      case "vault.close": {
        const had = this.vault !== null;
        await this.close();
        return r({ closed: had });
      }
      case "vault.stat":
        return r(this.vault ? this.vault.stat() : null);
      case "vault.recent":
        return r(this.options.recents ? await this.options.recents.list() : []);

      case "vault.localUser.set":
        return r(
          await this.need().setLocalUser(p as OpPayload<"vault.localUser.set">),
        );
      case "org.update":
        return r(await this.need().updateOrg(p as OpPayload<"org.update">));
      case "naming.get":
        return r(this.need().state.naming);
      case "assets.get":
        return r(this.need().state.assets);
      case "tour.completed.set": {
        const { completed } = p as OpPayload<"tour.completed.set">;
        await this.need().setTourCompleted(completed);
        return r({ completed });
      }
      case "interest.upgrade.set": {
        const { interested } = p as OpPayload<"interest.upgrade.set">;
        await this.need().setUpgradeInterest(interested);
        return r({ interested });
      }

      case "subject.list":
        return r(
          listSubjects(this.need(), (p as OpPayload<"subject.list">) ?? {}),
        );
      case "subject.get":
        return r(getSubject(this.need(), (p as OpPayload<"subject.get">).id));
      case "subject.upsert":
        return r(
          await upsertSubject(
            this.need(),
            (p as OpPayload<"subject.upsert">).subject,
          ),
        );
      case "subject.delete": {
        const { id, hard } = p as OpPayload<"subject.delete">;
        return r(await deleteSubject(this.need(), id, hard ?? false));
      }
      case "subject.attachFile":
        return r(await attachFile(this.need(), p));
      case "subject.files.list":
        return r(
          listFiles(
            this.need(),
            (p as OpPayload<"subject.files.list">).subjectId,
          ),
        );
      case "subject.files.remove": {
        const { subjectId, fileId } = p as OpPayload<"subject.files.remove">;
        await removeFile(this.need(), subjectId, fileId);
        return r({ removed: true as const });
      }
      case "subject.files.path": {
        const { subjectId, fileId } = p as OpPayload<"subject.files.path">;
        return r({ path: await filePath(this.need(), subjectId, fileId) });
      }

      case "kyc.config.get":
        return r(getKycConfig(this.need()));
      case "kyc.config.setDefault":
        return r(await setDefaultMethod(this.need(), p));
      case "kyc.chain.verify":
        return r(verifyKycChain(this.need()));
      case "kyc.history":
        return r(kycHistory(this.need(), p));
      case "applicant.list":
        return r(listApplicants(this.need(), p));
      case "applicant.get":
        return r(getApplicant(this.need(), p));
      case "applicant.manual":
        return r(await recordManualKyc(this.need(), p));
      case "applicant.override":
        return r(await overrideKyc(this.need(), p));
      case "kyc.connection.save":
        return r(await saveConnection(this.need(), p));
      case "kyc.connection.tested":
        return r(await recordConnectionTest(this.need(), p));
      case "kyc.connection.disable":
        return r(await disableConnection(this.need(), p));
      case "applicant.sumsub.created":
        return r(await recordSumsubApplicant(this.need(), p));
      case "applicant.link.record":
        return r(await recordLink(this.need(), p));
      case "applicant.fetch.record":
        return r(await recordFetch(this.need(), p));

      case "wallet.list":
        return r(
          listWallets(this.need(), (p as OpPayload<"wallet.list">) ?? {}),
        );
      case "wallet.get":
        return r(getWallet(this.need(), (p as OpPayload<"wallet.get">).id));
      case "wallet.upsert":
        return r(
          await upsertWallet(
            this.need(),
            (p as OpPayload<"wallet.upsert">).wallet,
          ),
        );

      case "link.subjectWallet.set":
        return r(await setSubjectWallet(this.need(), p));
      case "link.subjectWallet.remove":
        return r(await removeSubjectWallet(this.need(), p));
      case "link.subjectTx.set":
        return r(await setSubjectTx(this.need(), p));
      case "link.subjectTx.remove":
        return r(await removeSubjectTx(this.need(), p));
      case "link.walletTx.set":
        return r(await setWalletTx(this.need(), p));
      case "link.walletTx.remove":
        return r(await removeWalletTx(this.need(), p));

      case "tx.list":
        return r(
          listTransactions(this.need(), (p as OpPayload<"tx.list">) ?? {}),
        );
      case "tx.get":
        return r(getTransaction(this.need(), (p as OpPayload<"tx.get">).id));
      case "tx.draft.list":
        return r(listDrafts(this.need()));
      case "tx.draft.save":
        return r(
          await saveDraft(this.need(), (p as OpPayload<"tx.draft.save">).tx),
        );
      case "tx.draft.delete": {
        await deleteDraft(this.need(), (p as OpPayload<"tx.draft.delete">).id);
        return r({ deleted: true as const });
      }
      case "tx.post":
        return r(await postTransaction(this.need(), p));
      case "tx.void":
        return r(await voidTransaction(this.need(), p));
      case "tx.adjust":
        return r(await adjustTransaction(this.need(), p));
      case "tx.chain.verify":
        return r(verifyChain(this.need()));
      case "tx.signature.set":
        return r(await setTxSignature(this.need(), p));
      case "tx.settlement.update":
        return r(await updateTxSettlement(this.need(), p));
      case "tx.document.exported":
        return r(await recordTxDocumentExport(this.need(), p));
      case "tx.events.list":
        return r(
          listTxEvents(this.need(), (p as OpPayload<"tx.events.list">).txId),
        );
      case "tx.events.chain.verify":
        return r(verifyTxEventsChain(this.need()));

      case "kyt.list":
        return r(listKyt(this.need(), (p as OpPayload<"kyt.list">).txId));
      case "kyt.summary":
        return r(kytSummary(this.need()));
      case "kyt.record":
        return r(await recordKyt(this.need(), p));
      case "kyt.chain.verify":
        return r(verifyKytChain(this.need()));
      case "kyt.sumsub.payload":
        return r(
          kytSubmitPayload(
            this.need(),
            (p as OpPayload<"kyt.sumsub.payload">).txId,
          ),
        );
      case "kyt.sumsub.record":
        return r(await recordSumsubKyt(this.need(), p));

      case "riskForm.list":
        return r(
          listRiskForms(this.need(), (p as OpPayload<"riskForm.list">) ?? {}),
        );
      case "riskForm.get":
        return r(getRiskForm(this.need(), (p as OpPayload<"riskForm.get">).id));
      case "riskForm.save":
        return r(
          await saveRiskForm(
            this.need(),
            (p as OpPayload<"riskForm.save">).form,
          ),
        );
      case "riskForm.setActive": {
        const { id, active } = p as OpPayload<"riskForm.setActive">;
        return r(await setRiskFormActive(this.need(), id, active));
      }
      case "risk.score": {
        const { formId, answers } = p as OpPayload<"risk.score">;
        return r(scoreRiskForm(getRiskForm(this.need(), formId), answers));
      }
      case "risk.prefill":
        return r(prefillRiskForm(this.need(), p as OpPayload<"risk.prefill">));
      case "risk.assess":
        return r(await assessRisk(this.need(), p));
      case "risk.assessments.list":
        return r(
          listRiskAssessments(
            this.need(),
            p as OpPayload<"risk.assessments.list">,
          ),
        );
      case "risk.apply":
        return r(
          await applyRiskAssessment(this.need(), p as OpPayload<"risk.apply">),
        );
      case "risk.chain.verify":
        return r(verifyRiskChain(this.need()));

      case "rates.list":
        return r(listRates(this.need(), (p as OpPayload<"rates.list">) ?? {}));
      case "rates.lookup": {
        const { date, asset } = p as OpPayload<"rates.lookup">;
        return r(lookupRate(this.need(), date, asset));
      }
      case "rates.today":
        return r(ratesToday(this.need()));
      case "rates.record":
        return r(await recordRate(this.need(), p));
      case "rates.remove":
        return r(await removeRate(this.need(), p as OpPayload<"rates.remove">));

      case "order.queue": {
        const vault = this.need();
        const subjectId = (p as OpPayload<"order.queue">)?.subjectId;
        return r({
          rows: listOrders(vault, { subjectId }, true),
          operators: [{ id: vault.actor, name: vault.actor }],
          me: vault.actor,
        });
      }
      case "order.assign":
        return r(await assignOrder(this.need(), p));
      case "order.list":
        return r(
          listOrders(
            this.need(),
            ((p as OpPayload<"order.list">) ?? {}) as never,
          ),
        );
      case "order.get":
        return r(getOrder(this.need(), (p as OpPayload<"order.get">).id));
      case "order.create":
        return r(await createOrder(this.need(), p));
      case "order.update":
        return r(await updateOrder(this.need(), p));
      case "order.transition":
        return r(await transitionOrder(this.need(), p));
      case "order.linkSourcing":
        return r(
          await linkSourcingTx(
            this.need(),
            p as OpPayload<"order.linkSourcing">,
          ),
        );

      case "case.list":
        return r(
          listCases(
            this.need(),
            ((p as OpPayload<"case.list">) ?? {}) as never,
          ),
        );
      case "case.get":
        return r(getCase(this.need(), (p as OpPayload<"case.get">).id));
      case "case.upsert":
        return r(
          await upsertCase(this.need(), (p as OpPayload<"case.upsert">).case),
        );

      case "search": {
        const { q, limit } = p as OpPayload<"search">;
        return r(search(this.need(), q, limit));
      }
      case "graph.forSubject":
        return r(
          graphForSubject(this.need(), (p as OpPayload<"graph.forSubject">).id),
        );
      case "graph.forWallet":
        return r(
          graphForWallet(this.need(), (p as OpPayload<"graph.forWallet">).id),
        );
      case "crosscheck.list":
        return r(crossCheck(this.need()));
      case "dashboard.stats":
        return r(await dashboard(this.need()));

      case "export.xlsx":
        return r(
          await exportXlsx(this.need(), (p as OpPayload<"export.xlsx">)?.scope),
        );
      case "export.pdf":
        return r(
          await exportPdf(this.need(), (p as OpPayload<"export.pdf">)?.scope),
        );
      case "export.md":
        return r(
          await exportMarkdown(
            this.need(),
            (p as OpPayload<"export.md">)?.scope,
          ),
        );

      case "export.dossierPdf":
        return r(await exportDossierPdf(this.need(), p));
      case "export.instructionPdf":
        return r(await exportInstructionPdf(this.need(), p));

      case "seed.install":
        return r(await installSeed(this.need()));
      case "seed.remove":
        return r(await removeSeed(this.need()));

      case "audit.list":
        return r(
          await this.need().auditList(
            (p as OpPayload<"audit.list">)?.limit ?? 50,
          ),
        );

      case "proposal.list":
        return r(await listProposals(this.need()));
      case "proposal.apply": {
        const { file } = p as OpPayload<"proposal.apply">;
        const vault = this.need();
        const { proposal } = await readProposal(vault, file);
        const wrapped = wrapProposalPayload(proposal.kind, proposal.payload);
        await this.dispatch(proposal.kind, wrapped as never);
        await archiveProposal(vault, file, "applied");
        await vault.audit("proposal.applied", "proposal", file, {
          op: proposal.kind,
          note: proposal.note ?? null,
        });
        return r({ applied: true as const, op: proposal.kind, file });
      }
      case "proposal.dismiss": {
        const { file } = p as OpPayload<"proposal.dismiss">;
        const vault = this.need();
        await archiveProposal(vault, file, "dismissed");
        await vault.audit("proposal.dismissed", "proposal", file, {});
        return r({ dismissed: true as const, file });
      }

      case "hosted.linkStatus": {
        const c = this.need().config;
        return r({ linked: c.hosted.linked, orgId: c.hosted.orgId });
      }
      case "pack.list":
        return r(await listShippedPacks());
      case "pack.get":
        return r(this.need().state.pack);
      case "pack.set":
        return r(await this.need().setPack((p as OpPayload<"pack.set">).id));
      case "pack.override":
        return r(
          await this.need().setPackOverride(p as OpPayload<"pack.override">),
        );
      case "pack.customize":
        return r(
          await this.need().customizePack(p as OpPayload<"pack.customize">),
        );
      case "sync.status":
        return r({ linked: false as const, queued: 0 as const });
      case "sync.push":
      case "sync.pull":
        return r({ ok: false as const, code: "COMING_SOON" as const });

      default:
        throw new EngineError("UNKNOWN_OP", { detail: String(op) });
    }
  }

  private async touchRecent(): Promise<void> {
    if (!this.vault || !this.options.recents) return;
    const s = this.vault.stat();
    await this.options.recents.touch({
      path: s.path,
      displayName: s.displayName,
      lastOpenedAt: new Date().toISOString(),
    });
  }
}

export function isKnownOp(op: string): op is OpName {
  return (OP_NAMES as readonly string[]).includes(op);
}
