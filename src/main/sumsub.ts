import {
  SUMSUB_BASE_URL,
  SUMSUB_LINK_TTL_SEC,
  classifyError,
  createApplicantRequest,
  environmentOfToken,
  getApplicantRequest,
  getByExternalIdRequest,
  kytSubmitRequest,
  maskToken,
  normalizeApplicant,
  normalizeKyt,
  signedHeaders,
  websdkLinkRequest,
  type SumsubRequest,
} from "@apollo/engine/kyc";
import type {
  EngineResult,
  OpName,
  OpPayload,
  OpResult,
} from "@apollo/engine/protocol";
import type {
  Applicant,
  DeskRole,
  KycConfig,
  Subject,
  SumsubEnvironment,
} from "@apollo/engine/schema";
import type {
  HostOps,
  KytOutcome,
  SumsubCode,
  SumsubKeyStatus,
  SumsubOutcome,
} from "../shared/host-ops.ts";
import {
  SecretsUnavailableError,
  getSecret,
  putSecret,
  secretsAvailable,
} from "./secrets.ts";

/**
 * Sumsub BYOK, host half (CASP_KYC_CREATE_AND_BYOK §3.5–3.6, §4). Main owns
 * the network and the keys; the engine only ever receives outcomes through
 * its internal ops, so the vault stays offline-first and keys never touch it.
 */

const TIMEOUT_MS = 30_000;

export interface EngineLike {
  invoke<K extends OpName>(
    op: K,
    payload: OpPayload<K>,
  ): Promise<EngineResult<OpResult<K>>>;
}

export interface SumsubDeps {
  engine: EngineLike;
  role: () => DeskRole;
  fetch?: typeof fetch;
}

type HttpResult =
  | { ok: true; status: number; json: unknown }
  | { ok: false; status: number | null; json: unknown; code: SumsubCode };

async function call(
  deps: SumsubDeps,
  req: SumsubRequest,
  keys: { appToken: string; appSecret: string },
): Promise<HttpResult> {
  const doFetch = deps.fetch ?? fetch;
  let res: Response;
  try {
    res = await doFetch(`${SUMSUB_BASE_URL}${req.path}`, {
      method: req.method,
      headers: signedHeaders(req, keys.appToken, keys.appSecret),
      body: req.body || undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const timeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    return {
      ok: false,
      status: null,
      json: null,
      code: timeout ? "SUMSUB_TIMEOUT" : "SUMSUB_NETWORK",
    };
  }
  const text = await res.text();
  let json: unknown = text;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* keep text */
  }
  if (res.ok) return { ok: true, status: res.status, json };
  return {
    ok: false,
    status: res.status,
    json,
    code: classifyError(res.status, json),
  };
}

function providerDetail(json: unknown): string | null {
  if (!json) return null;
  if (typeof json === "string") return json.slice(0, 300);
  const o = json as { description?: unknown; errorName?: unknown };
  const d = typeof o.description === "string" ? o.description : null;
  return d ? d.slice(0, 300) : null;
}

function outcome(p: Partial<SumsubOutcome> & { ok: boolean }): SumsubOutcome {
  return {
    stage: "none",
    code: null,
    detail: null,
    applicant: null,
    config: null,
    ...p,
  };
}

async function engineCall<K extends OpName>(
  deps: SumsubDeps,
  op: K,
  payload: OpPayload<K>,
): Promise<
  | { ok: true; data: OpResult<K> }
  | { ok: false; code: string; detail: string | null }
> {
  const res = await deps.engine.invoke(op, payload);
  if (res.ok) return { ok: true, data: res.data };
  return { ok: false, code: res.code, detail: res.detail ?? res.messageEn };
}

async function loadContext(deps: SumsubDeps): Promise<
  | {
      ok: true;
      config: KycConfig;
      conn: NonNullable<KycConfig["sumsub"]>;
      keys: { appToken: string; appSecret: string };
    }
  | { ok: false; out: SumsubOutcome }
> {
  const cfg = await engineCall(deps, "kyc.config.get", undefined);
  if (!cfg.ok)
    return {
      ok: false,
      out: outcome({ ok: false, code: cfg.code, detail: cfg.detail }),
    };
  const conn = cfg.data.sumsub;
  if (!conn || conn.status !== "active")
    return {
      ok: false,
      out: outcome({ ok: false, code: "NOT_CONNECTED", config: cfg.data }),
    };
  if (!secretsAvailable())
    return {
      ok: false,
      out: outcome({
        ok: false,
        code: "SECRETS_UNAVAILABLE",
        config: cfg.data,
      }),
    };
  const keys = await getSecret(conn.secretRef);
  if (!keys)
    return {
      ok: false,
      out: outcome({
        ok: false,
        code: "SUMSUB_KEYS_MISSING",
        config: cfg.data,
      }),
    };
  return { ok: true, config: cfg.data, conn, keys };
}

/**
 * Token check without side effects (spec §1.2 step 3): look up an
 * applicant that cannot exist. 404 = the signature and token were
 * accepted; 401/403 = rejected.
 */
async function probe(
  deps: SumsubDeps,
  keys: { appToken: string; appSecret: string },
): Promise<{ ok: boolean; code: SumsubCode | null; detail: string | null }> {
  const res = await call(
    deps,
    getByExternalIdRequest(`opendram-connection-check-${Date.now()}`),
    keys,
  );
  if (res.ok || res.code === "SUMSUB_NOT_FOUND")
    return { ok: true, code: null, detail: null };
  return { ok: false, code: res.code, detail: providerDetail(res.json) };
}

// ---- settings ------------------------------------------------------------------

export async function keyStatus(deps: SumsubDeps): Promise<SumsubKeyStatus> {
  const encryptionAvailable = secretsAvailable();
  const cfg = await engineCall(deps, "kyc.config.get", undefined);
  const ref = cfg.ok ? cfg.data.sumsub?.secretRef : undefined;
  return {
    encryptionAvailable,
    keysPresent: Boolean(ref && encryptionAvailable && (await getSecret(ref))),
  };
}

export async function connect(
  deps: SumsubDeps,
  input: HostOps["kyc.sumsub.connect"]["payload"],
): Promise<SumsubOutcome> {
  const appToken = input.appToken.trim();
  const appSecret = input.appSecret.trim();
  const levelName = input.levelName.trim();
  if (!appToken || !appSecret || !levelName)
    return outcome({ ok: false, code: "VALIDATION" });
  const tokenEnv = environmentOfToken(appToken);
  if (tokenEnv && tokenEnv !== input.environment)
    return outcome({
      ok: false,
      code: "SUMSUB_ENV_MISMATCH",
      detail: tokenEnv,
    });
  if (!secretsAvailable())
    return outcome({ ok: false, code: "SECRETS_UNAVAILABLE" });

  const test = await probe(deps, { appToken, appSecret });
  if (!test.ok)
    return outcome({ ok: false, code: test.code, detail: test.detail });

  const stat = await engineCall(deps, "vault.stat", undefined);
  if (!stat.ok || !stat.data)
    return outcome({ ok: false, code: stat.ok ? "VAULT_NOT_OPEN" : stat.code });
  const secretRef = secretRefFor(stat.data.vaultId, input.environment);
  try {
    await putSecret(secretRef, { appToken, appSecret });
  } catch (err) {
    if (err instanceof SecretsUnavailableError)
      return outcome({ ok: false, code: "SECRETS_UNAVAILABLE" });
    throw err;
  }
  const saved = await engineCall(deps, "kyc.connection.save", {
    displayName: input.displayName?.trim() || "Sumsub",
    environment: input.environment,
    levelName,
    tokenMasked: maskToken(appToken),
    secretRef,
    defaultForNewUsers: input.defaultForNewUsers ?? false,
    test: { ok: true, code: null },
    actorRole: deps.role(),
  });
  if (!saved.ok)
    return outcome({ ok: false, code: saved.code, detail: saved.detail });
  return outcome({ ok: true, config: saved.data });
}

export function secretRefFor(vaultId: string, env: SumsubEnvironment): string {
  return `sumsub.${vaultId}.${env}`;
}

export async function test(deps: SumsubDeps): Promise<SumsubOutcome> {
  const ctx = await loadContext(deps);
  if (!ctx.ok) return ctx.out;
  const res = await probe(deps, ctx.keys);
  const saved = await engineCall(deps, "kyc.connection.tested", {
    ok: res.ok,
    code: res.code,
    actorRole: deps.role(),
  });
  return outcome({
    ok: res.ok,
    code: res.code,
    detail: res.detail,
    config: saved.ok ? saved.data : ctx.config,
  });
}

export async function disconnect(deps: SumsubDeps): Promise<SumsubOutcome> {
  const res = await engineCall(deps, "kyc.connection.disable", {
    actorRole: deps.role(),
  });
  // Keys stay in the keychain until staff rotates (spec §1.2 "Disable").
  if (!res.ok)
    return outcome({ ok: false, code: res.code, detail: res.detail });
  return outcome({ ok: true, config: res.data });
}

// ---- per user -------------------------------------------------------------------

function identityOf(s: Subject) {
  const company = s.kind === "legal_entity";
  return {
    externalUserId: s.id,
    type: company ? ("company" as const) : ("individual" as const),
    email: s.email || undefined,
    phone: s.phone || undefined,
    firstName: s.firstName || undefined,
    lastName: s.lastName || undefined,
    legalName: s.legalName || s.displayName || undefined,
    registrationNumber: s.registrationNumber || undefined,
    dob: company ? null : s.dob,
    country: s.residency,
  };
}

/**
 * Spec §3.5 with the locked failure rule: the user already exists, so any
 * failure leaves them at not_started (or with applicant.created only) and
 * the UI offers Retry Sumsub or Continue with Manual.
 */
export async function start(
  deps: SumsubDeps,
  subjectId: string,
): Promise<SumsubOutcome> {
  const ctx = await loadContext(deps);
  if (!ctx.ok) return ctx.out;
  const subj = await engineCall(deps, "subject.get", { id: subjectId });
  if (!subj.ok)
    return outcome({ ok: false, code: subj.code, detail: subj.detail });
  const s = subj.data.meta;

  // Reuse an existing Sumsub applicant for this user (retry after a timeout).
  const list = await engineCall(deps, "applicant.list", { subjectId });
  let applicant: Applicant | null =
    (list.ok ? list.data : []).find(
      (a) => a.provider === "sumsub" && a.levelName === ctx.conn.levelName,
    ) ?? null;

  if (!applicant) {
    const who = identityOf(s);
    const created = await call(
      deps,
      createApplicantRequest(ctx.conn.levelName, who),
      ctx.keys,
    );
    let providerRef: string | null = null;
    if (created.ok) {
      providerRef = (created.json as { id?: string } | null)?.id ?? null;
    } else if (created.code === "SUMSUB_DUPLICATE") {
      // Spec §3.6: offer the existing Sumsub applicant for this externalUserId.
      const existing = await call(
        deps,
        getByExternalIdRequest(who.externalUserId),
        ctx.keys,
      );
      if (existing.ok)
        providerRef = (existing.json as { id?: string } | null)?.id ?? null;
    }
    if (!providerRef)
      return outcome({
        ok: false,
        stage: "none",
        code: created.ok ? "SUMSUB_REJECTED" : created.code,
        detail: created.ok ? null : providerDetail(created.json),
        config: ctx.config,
      });
    const rec = await engineCall(deps, "applicant.sumsub.created", {
      subjectId,
      providerRef,
      externalUserId: who.externalUserId,
      actorRole: deps.role(),
    });
    if (!rec.ok)
      return outcome({ ok: false, code: rec.code, detail: rec.detail });
    applicant = rec.data;
  }
  return mintLink(deps, ctx, s, applicant);
}

async function mintLink(
  deps: SumsubDeps,
  ctx: Extract<Awaited<ReturnType<typeof loadContext>>, { ok: true }>,
  s: Subject,
  applicant: Applicant,
): Promise<SumsubOutcome> {
  const res = await call(
    deps,
    websdkLinkRequest(
      applicant.levelName,
      {
        externalUserId: applicant.externalUserId,
        email: s.email || undefined,
        phone: s.phone || undefined,
      },
      SUMSUB_LINK_TTL_SEC,
    ),
    ctx.keys,
  );
  const url = res.ok ? (res.json as { url?: string } | null)?.url : null;
  if (!res.ok || !url)
    return outcome({
      ok: false,
      stage: "created",
      code: res.ok ? "SUMSUB_REJECTED" : res.code,
      detail: res.ok ? null : providerDetail(res.json),
      applicant,
      config: ctx.config,
    });
  const expiresAt = isoWithOffset(
    new Date(Date.now() + SUMSUB_LINK_TTL_SEC * 1000),
  );
  const rec = await engineCall(deps, "applicant.link.record", {
    applicantId: applicant.id,
    linkUrl: url,
    expiresAt,
    ttlSec: SUMSUB_LINK_TTL_SEC,
    actorRole: deps.role(),
  });
  if (!rec.ok)
    return outcome({
      ok: false,
      stage: "created",
      code: rec.code,
      detail: rec.detail,
      applicant,
    });
  return outcome({
    ok: true,
    stage: "link",
    applicant: rec.data,
    config: ctx.config,
  });
}

export async function link(
  deps: SumsubDeps,
  applicantId: string,
): Promise<SumsubOutcome> {
  const ctx = await loadContext(deps);
  if (!ctx.ok) return ctx.out;
  const a = await engineCall(deps, "applicant.get", { id: applicantId });
  if (!a.ok) return outcome({ ok: false, code: a.code, detail: a.detail });
  const subj = await engineCall(deps, "subject.get", { id: a.data.customerId });
  if (!subj.ok)
    return outcome({ ok: false, code: subj.code, detail: subj.detail });
  return mintLink(deps, ctx, subj.data.meta, a.data);
}

export async function fetchStatus(
  deps: SumsubDeps,
  applicantId: string,
): Promise<SumsubOutcome> {
  const ctx = await loadContext(deps);
  if (!ctx.ok) return ctx.out;
  const a = await engineCall(deps, "applicant.get", { id: applicantId });
  if (!a.ok) return outcome({ ok: false, code: a.code, detail: a.detail });
  const res = await call(
    deps,
    getApplicantRequest(a.data.providerRef),
    ctx.keys,
  );
  if (!res.ok)
    return outcome({
      ok: false,
      stage: "created",
      code: res.code,
      detail: providerDetail(res.json),
      applicant: a.data,
    });
  const rec = await engineCall(deps, "applicant.fetch.record", {
    applicantId,
    result: normalizeApplicant(res.json),
    actorRole: deps.role(),
  });
  if (!rec.ok)
    return outcome({
      ok: false,
      code: rec.code,
      detail: rec.detail,
      applicant: a.data,
    });
  return outcome({
    ok: true,
    stage: "fetched",
    applicant: rec.data,
    config: ctx.config,
  });
}

/**
 * Score one posted transaction with Sumsub Transaction Monitoring. The
 * engine builds the request from the ledger and records the matched rules;
 * main only signs, sends, and normalizes.
 */
export async function submitKyt(
  deps: SumsubDeps,
  txId: string,
): Promise<KytOutcome> {
  const fail = (code: string | null, detail: string | null = null) => ({
    ok: false,
    code,
    detail,
    view: null,
  });
  const ctx = await loadContext(deps);
  if (!ctx.ok) return fail(ctx.out.code, ctx.out.detail);
  const built = await engineCall(deps, "kyt.sumsub.payload", { txId });
  if (!built.ok) return fail(built.code, built.detail);
  const res = await call(
    deps,
    kytSubmitRequest(built.data.applicantRef, built.data.body),
    ctx.keys,
  );
  const response =
    !res.ok && (res.status === 409 || res.status === null)
      ? await call(
          deps,
          {
            method: "GET",
            path: `/resources/kyt/txns/-;data.txnId=${encodeURIComponent(built.data.body.txnId)}/one`,
            body: "",
          },
          ctx.keys,
        )
      : res;
  if (!response.ok)
    return fail(res.ok ? response.code : res.code, providerDetail(res.json));
  const rec = await engineCall(deps, "kyt.sumsub.record", {
    txId,
    result: normalizeKyt(response.json),
    actorRole: deps.role(),
  });
  if (!rec.ok) return fail(rec.code, rec.detail);
  return { ok: true, code: null, detail: null, view: rec.data };
}

/** ISO-8601 with the machine's local offset (the engine requires an offset). */
function isoWithOffset(d: Date): string {
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const hh = String(Math.floor(Math.abs(off) / 60)).padStart(2, "0");
  const mm = String(Math.abs(off) % 60).padStart(2, "0");
  const local = new Date(d.getTime() + off * 60_000).toISOString().slice(0, 19);
  return `${local}${sign}${hh}:${mm}`;
}
