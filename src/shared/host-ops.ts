import type {
  WorkspaceAiReview,
  WorkspaceConnection,
  WorkspaceRoster,
  SavedWorkspaceInfo,
  WorkspaceSessionInfo,
  WorkspaceSetupDraft,
  WorkspaceSetupInput,
} from "./workspace.ts";
/**
 * Ops handled by Electron main (not the engine). They share the same
 * `window.casp.invoke(op, payload)` door so the renderer has one API.
 * Kept free of Node/Electron imports so both sides can import this file.
 */
import type { AiChatPatch, AiOps, AiProvider } from "./ai.ts";
import type { ShortcutOverrides } from "./shortcuts.ts";
import type { EngineFailure } from "@apollo/engine/protocol";
import type { KytView } from "@apollo/engine";
import type {
  Applicant,
  DeskRole,
  KycConfig,
  SumsubEnvironment,
} from "@apollo/engine/schema";

export type AuthState =
  "signedOut" | "signedIn" | "offlineGrace" | "expired" | "signingIn";

export interface AuthStatus {
  /** True once the stored session has been checked on launch. */
  initialized: boolean;
  /** A successful sign-up or sign-in has completed on this installation. */
  hasRegisteredAccount: boolean;
  state: AuthState;
  email: string | null;
  userId: string | null;
  tenantId: string | null;
  displayName: string | null;
  plan: "free" | "pro";
  entitlements: Entitlements | null;
  /** Milliseconds since epoch when the access token expires; null when signed out. */
  accessExpiresAt: number | null;
  lastError: string | null;
  /** True when the desktop is configured to use dev tokens instead of Clerk. */
  devMode: boolean;
}

export interface Entitlements {
  plan: "free" | "pro";
  status: "active" | "past_due" | "canceled";
  currentPeriodEnd: string | null;
  credits: { kyc: number; aml: number; kyt: number };
  features: { hostedSync: boolean; vendorKyc: boolean; extraSeats: boolean };
}

export interface HostInfo {
  appVersion: string;
  electronVersion: string;
  nodeVersion: string;
  chromeVersion: string;
  platform: "darwin" | "win32" | "linux";
  isPackaged: boolean;
  hostedPortalEnabled: boolean;
  apiUrl: string;
  /** False when this build cannot send reports at all (the toggle is hidden). */
  telemetryAvailable: boolean;
  /** Public privacy notice; null when this build has no web origin. */
  privacyUrl: string | null;
  /** Installer download page, for when the app cannot update itself. */
  downloadUrl: string | null;
}

export interface HostSettings {
  theme: "system" | "light" | "dark";
  locale: "hy" | "ru" | "en" | null;
  lastVaultPath: string | null;
  sidebarWidth: number;
  shortcuts?: ShortcutOverrides;
  /**
   * Who is at this desk. Stamped on KYC events and bookings. Operators
   * cannot override the KYC booking gate. Honour system on one machine.
   */
  deskRole?: DeskRole;
  /** Share anonymous usage and error reports. On unless turned off. */
  telemetry?: boolean;
}

/** Codes a Sumsub host op can fail with (engine codes pass through too). */
export type SumsubCode =
  | "SUMSUB_AUTH"
  | "SUMSUB_LEVEL"
  | "SUMSUB_DUPLICATE"
  | "SUMSUB_NOT_FOUND"
  | "SUMSUB_RATE_LIMIT"
  | "SUMSUB_TIMEOUT"
  | "SUMSUB_NETWORK"
  | "SUMSUB_REJECTED"
  | "SUMSUB_ENV_MISMATCH"
  | "SUMSUB_KEYS_MISSING"
  | "SECRETS_UNAVAILABLE"
  | "NOT_CONNECTED";

/**
 * A Sumsub round-trip never throws to the renderer: the user is already
 * saved, so the UI needs the stage that failed to offer Retry or Manual.
 */
export interface SumsubOutcome {
  ok: boolean;
  /** created = applicant exists at Sumsub; link = hosted link minted. */
  stage: "none" | "created" | "link" | "fetched";
  code: SumsubCode | string | null;
  /** Provider or engine detail for the error line (never secrets). */
  detail: string | null;
  applicant: Applicant | null;
  config: KycConfig | null;
}

/** Outcome of sending one transaction to Sumsub Transaction Monitoring. */
export interface KytOutcome {
  ok: boolean;
  code: SumsubCode | string | null;
  detail: string | null;
  view: KytView | null;
}

export interface SumsubKeyStatus {
  /** OS keychain encryption usable on this machine. */
  encryptionAvailable: boolean;
  /** Keys for the vault's connection are stored on this computer. */
  keysPresent: boolean;
}

export interface RecentVault {
  path: string;
  displayName: string;
  lastOpenedAt: string;
  archived?: boolean;
  /** The team workspace this vault was uploaded to (set by "Import"). */
  workspace?: Pick<WorkspaceConnection, "provider" | "origin" | "project"> & {
    name: string;
  };
}

export interface HostOps extends AiOps {
  "host.info": { payload: void; result: HostInfo };
  "host.settings.get": { payload: void; result: HostSettings };
  "host.settings.set": { payload: Partial<HostSettings>; result: HostSettings };
  "host.shortcuts.capture": { payload: { active: boolean }; result: void };
  "host.pickFolder": {
    payload: { mode: "open" | "create"; title?: string; buttonLabel?: string };
    result: { path: string | null };
  };
  "host.pickFiles": {
    payload: { title?: string; multiple?: boolean };
    result: { paths: string[] };
  };
  /** Only paths inside the open vault are revealed or opened. */
  "host.reveal": { payload: { path: string }; result: { ok: boolean } };
  "host.openPath": {
    payload: { path: string };
    result: { ok: boolean; error?: string };
  };
  "host.openExternal": { payload: { url: string }; result: { ok: boolean } };
  "host.recents": { payload: void; result: RecentVault[] };
  "host.recents.remove": { payload: { path: string }; result: RecentVault[] };
  /**
   * Move a local vault folder to the Trash. A vault uploaded to a team
   * workspace is uploaded again first (finishing or verifying the upload);
   * if that can't complete, nothing is deleted.
   */
  "host.vault.delete": {
    payload: { path: string };
    result: { uploadedTo: string | null };
  };
  "host.window.minimize": { payload: void; result: void };
  "host.window.toggleMaximize": { payload: void; result: void };
  "host.window.close": { payload: void; result: void };
  /** Renderer error type and stack; main keeps only file:line:col frames. */
  "host.telemetry.error": {
    payload: {
      kind: "error" | "unhandledRejection";
      name: string;
      stack?: string;
    };
    result: void;
  };

  /** Opens a landing Help article in the browser, in the app's language. */
  "host.openHelp": {
    payload: { slug: string; locale?: "hy" | "ru" | "en" };
    result: { ok: boolean; url: string };
  };

  "kyc.sumsub.keys": { payload: void; result: SumsubKeyStatus };
  "kyc.sumsub.connect": {
    payload: {
      displayName?: string;
      environment: SumsubEnvironment;
      appToken: string;
      appSecret: string;
      levelName: string;
      defaultForNewUsers?: boolean;
    };
    result: SumsubOutcome;
  };
  "kyc.sumsub.test": { payload: void; result: SumsubOutcome };
  "kyc.sumsub.disconnect": { payload: void; result: SumsubOutcome };
  /** Create (or reuse) the Sumsub applicant for a saved user, then mint a link. */
  "kyc.sumsub.start": { payload: { subjectId: string }; result: SumsubOutcome };
  "kyc.sumsub.link": {
    payload: { applicantId: string };
    result: SumsubOutcome;
  };
  "kyc.sumsub.fetch": {
    payload: { applicantId: string };
    result: SumsubOutcome;
  };
  /** Score a posted transaction with Sumsub KYT; rows land in kyt/events.jsonl. */
  "kyc.sumsub.kyt": { payload: { txId: string }; result: KytOutcome };

  "auth.status": { payload: void; result: AuthStatus };
  "auth.signIn": {
    payload: { mode: "signIn" | "signUp" } | void;
    result: AuthStatus;
  };
  "auth.signOut": { payload: void; result: AuthStatus };
  "auth.refresh": { payload: void; result: AuthStatus };

  "workspace.status": { payload: void; result: WorkspaceSessionInfo | null };
  "workspace.list": {
    payload: void;
    result: SavedWorkspaceInfo[];
  };
  "workspace.neonPilot": { payload: void; result: boolean };
  "workspace.pending": { payload: void; result: string | null };
  /** The unfinished owner setup, if any (see WorkspaceSetupDraft). */
  "workspace.draft.get": { payload: void; result: WorkspaceSetupDraft | null };
  /** Save what the owner typed so far (no link, no token), or null to discard. */
  "workspace.draft.save": {
    payload: Omit<WorkspaceSetupDraft, "link" | "savedAt"> | null;
    result: void;
  };
  "workspace.setup": {
    payload: WorkspaceSetupInput & { mode: "create" | "upgrade" | "recover" };
    result: string | null;
  };
  "workspace.accept": {
    // A null password resumes only a verified, password-saved session in main.
    payload: { link: string; password: string | null };
    result:
      | WorkspaceSessionInfo
      | { passwordSaved: true; issue: string; status: number };
  };
  "workspace.signIn": {
    payload: WorkspaceConnection & { email: string; password: string };
    result: WorkspaceSessionInfo;
  };
  /** Sends the reset email. Main remembers which account asked. */
  "workspace.requestReset": {
    payload: WorkspaceConnection & { email: string };
    result: void;
  };
  /** Checks the emailed code. The session it grants stays in main. */
  "workspace.verifyReset": { payload: { code: string }; result: void };
  /** Owner maintenance: reset emails carry a code (needs SMTP) or a link. */
  "workspace.resetEmail": {
    payload: { project: string; token: string; mode: "code" | "link" };
    result: void;
  };
  "workspace.open": {
    payload: Pick<WorkspaceConnection, "project" | "provider" | "origin">;
    result: WorkspaceSessionInfo;
  };
  /** End the session; the workspace stays in the saved list. */
  "workspace.signOut": { payload: void; result: void };
  /** Remove a saved workspace, its email and its session from this device. */
  "workspace.forget": {
    payload: Pick<WorkspaceConnection, "project" | "provider" | "origin">;
    result: void;
  };
  "workspace.ai.create": {
    payload: { selection: string[] };
    result: { path: string | null };
  };
  "workspace.ai.review": { payload: void; result: WorkspaceAiReview };
  "workspace.ai.apply": { payload: void; result: { applied: number } };
  "workspace.transfer": {
    payload: { action: "import" | "backup" | "cancelImport" };
    result: { completed: boolean; path?: string };
  };
  "workspace.roster": { payload: void; result: WorkspaceRoster };
  "workspace.members": {
    payload:
      | { action: "invite"; email: string; role: DeskRole }
      | { action: "setRole"; id: string; role: DeskRole }
      | { action: "cancelInvite" | "removeMember" | "recovery"; id: string }
      | { action: "seatLimit"; seatLimit: number };
    result: string | null;
  };

  "hosted.portal": {
    payload: { which: "upgrade" | "adjustPlan" | "invite" };
    result: { comingSoon: boolean; opened: boolean; url: string | null };
  };
  "hosted.heartbeat": {
    payload: { vaultId: string };
    result: { linked: boolean; lastSeenAt: string | null } | null;
  };

  "update.check": {
    payload: void;
    result: { state: UpdateState; version: string | null };
  };
  "update.install": { payload: void; result: void };
}

export type UpdateState =
  | "idle"
  | "checking"
  | "available"
  | "downloading"
  | "ready"
  | "none"
  | "error"
  | "unsupported";

export type HostOpName = keyof HostOps;
export type HostOpPayload<K extends HostOpName> = HostOps[K]["payload"];
export type HostOpResult<K extends HostOpName> = HostOps[K]["result"];

export const HOST_OP_PREFIXES = [
  "host.",
  "auth.",
  "workspace.",
  "hosted.portal",
  "hosted.heartbeat",
  "update.",
  "kyc.sumsub.",
  "ai.",
] as const;

export function isHostOp(op: string): op is HostOpName {
  return HOST_OP_PREFIXES.some((p) => op.startsWith(p));
}

/** Events pushed from main to the renderer over `casp:event`. */
export type HostEvent =
  | { event: "changed"; data: { op: string } }
  | { event: "engine.ready"; data: null }
  | { event: "engine.crashed"; data: { code: number | null } }
  | { event: "auth.changed"; data: AuthStatus }
  | {
      event: "update.changed";
      data: { state: UpdateState; version: string | null; percent?: number };
    }
  | { event: "ai.providers"; data: AiProvider[] }
  | { event: "ai.chat"; data: { chatId: string; patch: AiChatPatch } }
  | { event: "deeplink.workspace"; data: null }
  | { event: "deeplink.open"; data: { path: string } }
  | { event: "menu"; data: { command: string } };

export type HostResult<T> = { ok: true; data: T } | EngineFailure;

export function hostFailure(
  code: EngineFailure["code"],
  detail?: string,
  field: string | null = null,
): EngineFailure {
  const messages: Record<string, [string, string, string]> = {
    INTERNAL: [
      "Անսպասելի սխալ։",
      "Непредвиденная ошибка.",
      "Unexpected error.",
    ],
    COMING_SOON: ["Շուտով։", "Скоро.", "Coming soon."],
    UNKNOWN_OP: [
      "Անհայտ գործողություն։",
      "Неизвестная операция.",
      "Unknown operation.",
    ],
  };
  const [hy, ru, en] = messages[code] ?? messages.INTERNAL!;
  return {
    ok: false,
    code,
    field,
    messageHy: hy,
    messageRu: ru,
    messageEn: en,
    ...(detail ? { detail } : {}),
  };
}
