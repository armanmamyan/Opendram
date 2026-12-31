/**
 * Phase B helper: run the real engine behind a tiny HTTP server so the
 * renderer can be developed in a normal browser (`yarn dev:web`). Host ops
 * (auth, dialogs) are stubbed with sensible dev values. Loopback only, and
 * only the `dev:web` page may call it: other web pages open in the same
 * browser are refused, so they cannot read or write vaults through it.
 *
 *   yarn bridge
 */
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import {
  Engine,
  INTERNAL_OPS,
  ROLE_STAMPED_OPS,
  isKnownOp,
} from "../packages/engine/src/protocol/index.ts";
import { newProvider } from "../src/shared/ai.ts";

const PORT = Number(process.env.CASP_BRIDGE_PORT ?? 4310);
/** Origins of `yarn dev:web` (vite.renderer-only.config.ts, port 8090). */
const ALLOWED_ORIGINS = new Set(
  (
    process.env.CASP_BRIDGE_ORIGINS ??
    "http://localhost:8090,http://127.0.0.1:8090"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
);
/** Host header must name loopback, which defeats DNS rebinding. */
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const engine = new Engine({ actor: "dev-bridge" });
const recents: { path: string; displayName: string; lastOpenedAt: string }[] =
  [];
const settings: Record<string, unknown> = {
  theme: "system",
  locale: null,
  lastVaultPath: null,
  sidebarWidth: 240,
  deskRole: "owner",
};

/** Sumsub needs the OS keychain; the browser bridge has none. */
const noKeychain = {
  ok: false,
  stage: "none",
  code: "SECRETS_UNAVAILABLE",
  detail: "Sumsub runs in the desktop app only",
  applicant: null,
  config: null,
};
/** AI tools run in the desktop app only; the pages still render. */
const aiProviders = (["codex", "claude", "cursor"] as const).map((driver) => ({
  ...newProvider(driver, driver),
  status: {
    state: "missing",
    version: null,
    account: null,
    models: [],
    detail: null,
    checkedAt: new Date().toISOString(),
  },
  signIn: null,
}));
let signedIn = process.env.CASP_BRIDGE_SIGNED_IN === "true";
let hasRegisteredAccount =
  signedIn || process.env.CASP_BRIDGE_REGISTERED === "true";

const authStatus = () => ({
  initialized: true,
  hasRegisteredAccount,
  state: signedIn ? "signedIn" : "signedOut",
  email: signedIn ? "dev@localhost" : null,
  userId: signedIn ? "dev-user" : null,
  tenantId: signedIn ? "dev-tenant" : null,
  displayName: signedIn ? "Dev tenant" : null,
  plan: "free",
  entitlements: signedIn
    ? {
        plan: "free",
        status: "active",
        currentPeriodEnd: null,
        credits: { kyc: 0, aml: 0, kyt: 0 },
        features: { hostedSync: false, vendorKyc: false, extraSeats: false },
      }
    : null,
  accessExpiresAt: signedIn ? Date.now() + 8 * 3600 * 1000 : null,
  lastError: null,
  devMode: true,
});

async function hostOp(
  op: string,
  payload: Record<string, unknown>,
): Promise<unknown> {
  switch (op) {
    case "host.info":
      return {
        appVersion: "dev",
        electronVersion: "",
        nodeVersion: process.version,
        chromeVersion: "",
        platform: process.platform,
        isPackaged: false,
        hostedPortalEnabled: false,
        apiUrl: "",
        telemetryAvailable: false,
        privacyUrl: null,
        downloadUrl: null,
      };
    case "host.settings.get":
      return {
        ...settings,
        lastVaultPath: recents[0]?.path ?? settings.lastVaultPath,
      };
    case "host.settings.set":
      Object.assign(settings, payload);
      return { ...settings };
    case "host.shortcuts.capture":
      return undefined;
    case "host.pickFolder":
      return { path: process.env.CASP_BRIDGE_PICK_FOLDER ?? null };
    case "host.pickFiles":
      return {
        paths: process.env.CASP_BRIDGE_PICK_FILE
          ? [process.env.CASP_BRIDGE_PICK_FILE]
          : [],
      };
    case "host.reveal":
    case "host.openPath":
    case "host.openExternal":
      console.log(`[bridge] ${op}`, payload);
      return { ok: true };
    case "host.recents":
      return recents;
    case "host.recents.remove":
      return recents;
    case "auth.status":
      return authStatus();
    case "auth.signIn":
      signedIn = true;
      hasRegisteredAccount = true;
      return authStatus();
    case "auth.signOut":
      signedIn = false;
      return authStatus();
    case "auth.refresh":
      return authStatus();
    case "hosted.portal":
      return { comingSoon: true, opened: false, url: null };
    case "hosted.heartbeat":
      return null;
    case "update.check":
      return { state: "unsupported", version: null };
    case "host.openHelp":
      console.log(`[bridge] ${op}`, payload);
      return { ok: true, url: `/help/${String(payload.slug)}` };
    case "ai.providers.list":
    case "ai.providers.refresh":
      return aiProviders;
    case "ai.chats.list":
      return { chats: [], hasFolder: true };
    case "ai.chats.get":
      return null;
    case "kyc.sumsub.keys":
      return { encryptionAvailable: false, keysPresent: false };
    case "kyc.sumsub.connect":
    case "kyc.sumsub.test":
    case "kyc.sumsub.disconnect":
    case "kyc.sumsub.start":
    case "kyc.sumsub.link":
    case "kyc.sumsub.fetch":
      return noKeychain;
    case "kyc.sumsub.kyt":
      return {
        ok: false,
        code: "SECRETS_UNAVAILABLE",
        detail: noKeychain.detail,
        view: null,
      };
    default:
      return undefined;
  }
}

function reply(res: ServerResponse, status: number, body?: unknown) {
  if (body === undefined) return res.writeHead(status).end();
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error("[bridge]", err);
    if (!res.headersSent) reply(res, 500, { ok: false, code: "INTERNAL" });
    else res.end();
  });
});

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (!ALLOWED_HOSTS.has(req.headers.host ?? "")) return reply(res, 403);
  const origin = req.headers.origin;
  if (origin !== undefined) {
    if (!ALLOWED_ORIGINS.has(origin)) return reply(res, 403);
    res.setHeader("access-control-allow-origin", origin);
    res.setHeader("vary", "origin");
    res.setHeader("access-control-allow-headers", "content-type");
  }
  if (req.method === "OPTIONS") return reply(res, 204);
  if (req.method !== "POST" || req.url !== "/invoke") return reply(res, 404);
  // A JSON content type forces a CORS preflight for any cross-site caller.
  if (!(req.headers["content-type"] ?? "").startsWith("application/json"))
    return reply(res, 415);
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 10_000_000) return reply(res, 413);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body || "{}");
  } catch {
    return reply(res, 400, {
      ok: false,
      code: "VALIDATION",
      detail: "bad JSON",
    });
  }
  const { op, payload } = (parsed ?? {}) as { op?: unknown; payload?: unknown };
  if (typeof op !== "string")
    return reply(res, 400, { ok: false, code: "UNKNOWN_OP" });
  let result: unknown;
  if (
    op.startsWith("host.") ||
    op.startsWith("ai.") ||
    op.startsWith("auth.") ||
    op.startsWith("hosted.portal") ||
    op.startsWith("hosted.heartbeat") ||
    op.startsWith("update.") ||
    op.startsWith("kyc.sumsub.")
  ) {
    result = {
      ok: true,
      data: await hostOp(op, (payload ?? {}) as Record<string, unknown>),
    };
  } else if (isKnownOp(op) && !INTERNAL_OPS.has(op)) {
    const stamped = ROLE_STAMPED_OPS.has(op)
      ? { ...((payload as object) ?? {}), actorRole: settings.deskRole }
      : payload;
    result = await engine.invoke(op, stamped as never);
    if (
      (result as { ok: boolean }).ok &&
      (op === "vault.open" || op === "vault.create")
    ) {
      const stat = (result as { data: { path: string; displayName: string } })
        .data;
      const idx = recents.findIndex((r) => r.path === stat.path);
      if (idx >= 0) recents.splice(idx, 1);
      recents.unshift({
        path: stat.path,
        displayName: stat.displayName,
        lastOpenedAt: new Date().toISOString(),
      });
    }
    // Like main: a vault with a local account acts in that account's role.
    if (
      (result as { ok: boolean }).ok &&
      (op === "vault.open" ||
        op === "vault.create" ||
        op === "vault.localUser.set")
    ) {
      const role = (result as { data: { localUser?: { role: string } | null } })
        .data.localUser?.role;
      if (role) Object.assign(settings, { deskRole: role });
    }
    if (op === "vault.recent") result = { ok: true, data: recents };
  } else {
    result = {
      ok: false,
      code: "UNKNOWN_OP",
      field: null,
      messageHy: "Անհայտ գործողություն։",
      messageRu: "Неизвестная операция.",
      messageEn: "Unknown operation.",
      detail: op,
    };
  }
  reply(res, 200, result);
}

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `[bridge] engine on http://127.0.0.1:${PORT}/invoke  (renderer: yarn workspace @apollo/desktop dev:web)`,
  );
});

process.on("SIGINT", () => void engine.close().finally(() => process.exit(0)));
