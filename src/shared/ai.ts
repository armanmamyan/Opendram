/**
 * AI providers and chat, shared by main and the renderer. Open Dram never
 * talks to a model API itself: it drives the AI command-line tool the user
 * already installed, so sign-ins stay with that tool.
 *
 * Provider presets and layout follow T3 Code (MIT, see NOTICE).
 */
export type AiDriverId =
  | "codex"
  | "claude"
  | "cursor"
  | "grok"
  | "opencode"
  | "antigravity"
  | "muse"
  | "pi";

/**
 * How an account is connected from inside the app:
 * - browser: a sign-in page opens and the tool finishes by itself
 * - code: the page shows a code the user pastes back
 * - terminal: the tool only signs in from its own terminal screen
 */
export type AiSignInKind = "browser" | "code" | "terminal";

export interface AiDriverInfo {
  id: AiDriverId;
  label: string;
  /** Account named on the sign-in button, e.g. "Continue with ChatGPT". */
  account: string;
  /** Program looked up on the PATH when no binary path is set. */
  binary: string;
  /** What launch arguments are passed to. */
  launchTarget: string;
  /** Folder setting understood by the tool, as an environment variable. */
  home: { env: string; placeholder: string } | null;
  /** Codex only: a second home that keeps its own auth.json. */
  shadowHome: string | null;
  signIn: AiSignInKind;
  /** Command shown when signing in happens in a terminal. */
  signInCommand: string;
  /** Environment variable that carries an API key, if the tool reads one. */
  apiKeyEnv: string | null;
  installUrl: string;
  /** Can stop and ask before changing files (otherwise "ask" is read-only). */
  canAsk: boolean;
}

export const AI_DRIVERS: readonly AiDriverInfo[] = [
  {
    id: "codex",
    label: "Codex",
    account: "ChatGPT",
    binary: "codex",
    launchTarget: "codex app-server",
    home: { env: "CODEX_HOME", placeholder: "~/.codex" },
    shadowHome: "~/.codex-opendram/personal",
    signIn: "browser",
    signInCommand: "codex login",
    // Codex keeps API keys in its own auth.json; see the driver's signIn.
    apiKeyEnv: "OPENAI_API_KEY",
    installUrl: "https://developers.openai.com/codex/cli",
    canAsk: true,
  },
  {
    id: "claude",
    label: "Claude",
    account: "Claude",
    binary: "claude",
    launchTarget: "claude",
    home: { env: "CLAUDE_CONFIG_DIR", placeholder: "~/.claude" },
    shadowHome: null,
    signIn: "code",
    signInCommand: "claude auth login",
    apiKeyEnv: "ANTHROPIC_API_KEY",
    installUrl: "https://code.claude.com/docs/en/setup",
    canAsk: true,
  },
  {
    id: "cursor",
    label: "Cursor",
    account: "Cursor",
    binary: "cursor-agent",
    launchTarget: "cursor-agent acp",
    home: null,
    shadowHome: null,
    signIn: "browser",
    signInCommand: "cursor-agent login",
    apiKeyEnv: "CURSOR_API_KEY",
    installUrl: "https://cursor.com/cli",
    canAsk: true,
  },
  {
    id: "grok",
    label: "Grok",
    account: "Grok",
    binary: "grok",
    launchTarget: "grok agent stdio",
    home: null,
    shadowHome: null,
    signIn: "browser",
    signInCommand: "grok login",
    apiKeyEnv: "XAI_API_KEY",
    installUrl: "https://x.ai/cli",
    canAsk: true,
  },
  {
    id: "opencode",
    label: "OpenCode",
    account: "OpenCode",
    binary: "opencode",
    launchTarget: "opencode acp",
    home: null,
    shadowHome: null,
    signIn: "terminal",
    signInCommand: "opencode auth login",
    apiKeyEnv: "OPENCODE_API_KEY",
    installUrl: "https://opencode.ai/docs",
    canAsk: true,
  },
  {
    id: "antigravity",
    label: "Antigravity",
    account: "Google",
    binary: "agy",
    launchTarget: "agy acp",
    home: null,
    shadowHome: null,
    signIn: "code",
    signInCommand: "agy acp --login",
    apiKeyEnv: "GEMINI_API_KEY",
    installUrl: "https://antigravity.google",
    canAsk: true,
  },
  {
    id: "muse",
    label: "Muse Code",
    account: "Meta",
    binary: "muse",
    launchTarget: "muse serve",
    home: null,
    shadowHome: null,
    signIn: "terminal",
    signInCommand: "muse login",
    apiKeyEnv: "META_API_KEY",
    installUrl: "https://www.npmjs.com/package/@muse-code/sdk",
    canAsk: true,
  },
  {
    id: "pi",
    label: "Pi",
    account: "Pi",
    binary: "pi",
    launchTarget: "pi --mode rpc",
    home: { env: "PI_CODING_AGENT_DIR", placeholder: "~/.pi/agent" },
    shadowHome: null,
    signIn: "terminal",
    signInCommand: "pi auth login",
    apiKeyEnv: null,
    installUrl: "https://pi.dev",
    canAsk: false,
  },
];

export function aiDriver(id: AiDriverId): AiDriverInfo {
  const found = AI_DRIVERS.find((d) => d.id === id);
  if (!found) throw new Error(`unknown AI driver: ${String(id)}`);
  return found;
}

export function isAiDriver(id: unknown): id is AiDriverId {
  return AI_DRIVERS.some((d) => d.id === id);
}

/** Marker colours offered beside the display name. */
export const AI_ACCENTS = [
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
] as const;

export interface AiEnvVar {
  name: string;
  /**
   * The renderer only ever receives null for a secret; sending null back
   * keeps the stored value.
   */
  value: string | null;
  secret: boolean;
}

/** One configured provider. Several may share a driver (two accounts). */
export interface AiProviderConfig {
  id: string;
  driver: AiDriverId;
  label: string;
  accent: string | null;
  enabled: boolean;
  binaryPath: string;
  homePath: string;
  shadowHomePath: string;
  launchArgs: string;
  env: AiEnvVar[];
}

export interface AiModel {
  id: string;
  name: string;
  efforts: string[];
  defaultEffort: string | null;
  isDefault: boolean;
}

export interface AiAccount {
  email: string | null;
  /** Plan as the tool names it ("plus", "max"), or null. */
  plan: string | null;
  /** True when an API key pays instead of a subscription. */
  apiKey: boolean;
}

export type AiProviderState =
  "unchecked" | "checking" | "ready" | "signedOut" | "missing" | "error";

export interface AiProviderStatus {
  state: AiProviderState;
  version: string | null;
  account: AiAccount | null;
  models: AiModel[];
  /** The tool's own words when something failed. */
  detail: string | null;
  checkedAt: string | null;
}

/** A sign-in in progress. */
export interface AiSignIn {
  phase: "starting" | "waiting" | "finishing";
  url: string | null;
  needsCode: boolean;
}

export interface AiProvider extends AiProviderConfig {
  status: AiProviderStatus;
  signIn: AiSignIn | null;
}

/** read: never changes files. ask: asks first. edit: edits files freely. */
export type AiAccess = "read" | "ask" | "edit";
export const AI_ACCESS: readonly AiAccess[] = ["read", "ask", "edit"];

export type AiToolKind = "command" | "edit" | "read" | "search" | "other";
export type AiToolStatus = "running" | "done" | "failed" | "declined";
export type AiApprovalStatus =
  "pending" | "allowed" | "allowedSession" | "declined" | "expired";
export type AiDecision = "once" | "session" | "decline";

export type AiChatItem =
  | { id: string; type: "user"; text: string; at: string }
  | { id: string; type: "assistant"; text: string; at: string }
  | { id: string; type: "reasoning"; text: string; at: string }
  | {
      id: string;
      type: "tool";
      kind: AiToolKind;
      title: string;
      detail: string;
      output: string;
      status: AiToolStatus;
      at: string;
    }
  | {
      id: string;
      type: "approval";
      kind: AiToolKind;
      title: string;
      detail: string;
      canAllowSession: boolean;
      status: AiApprovalStatus;
      at: string;
    }
  | {
      id: string;
      type: "error";
      /** Key of an `ai.error.*` sentence, or null when only `text` exists. */
      code: string | null;
      text: string;
      at: string;
    };

export interface AiChatMeta {
  id: string;
  title: string;
  providerId: string;
  model: string | null;
  effort: string | null;
  access: AiAccess;
  createdAt: string;
  updatedAt: string;
  running: boolean;
}

export interface AiChat extends AiChatMeta {
  items: AiChatItem[];
}

export interface AiChatOptions {
  providerId: string;
  model: string | null;
  effort: string | null;
  access: AiAccess;
}

export type AiChatPatch =
  | { type: "item"; item: AiChatItem }
  | { type: "delta"; itemId: string; text: string }
  | { type: "meta"; meta: AiChatMeta }
  | { type: "removed" };

/** Where the open chats belong, and whether they survive a restart. */
export interface AiChatList {
  chats: AiChatMeta[];
  /** Team workspaces have no folder for the tool to read. */
  hasFolder: boolean;
}

/** Host ops of this area; merged into HostOps. */
export interface AiOps {
  "ai.providers.list": { payload: void; result: AiProvider[] };
  /** Create or replace. The user confirms anything that changes what runs. */
  "ai.providers.save": {
    payload: { provider: AiProviderConfig; create: boolean };
    result: AiProvider[];
  };
  "ai.providers.remove": { payload: { id: string }; result: AiProvider[] };
  /** Ask the tool again (all enabled providers when no id is given). */
  "ai.providers.refresh": {
    payload: { id?: string } | void;
    result: AiProvider[];
  };
  "ai.auth.start": { payload: { id: string }; result: AiProvider[] };
  "ai.auth.code": { payload: { id: string; code: string }; result: void };
  "ai.auth.cancel": { payload: { id: string }; result: AiProvider[] };
  /** Opens the current sign-in page again. */
  "ai.auth.open": { payload: { id: string }; result: { ok: boolean } };
  "ai.auth.apiKey": {
    payload: { id: string; key: string };
    result: AiProvider[];
  };
  "ai.auth.signOut": { payload: { id: string }; result: AiProvider[] };
  /** Opens the tool's own install page. */
  "ai.install": { payload: { driver: AiDriverId }; result: { ok: boolean } };

  "ai.chats.list": { payload: void; result: AiChatList };
  "ai.chats.get": { payload: { id: string }; result: AiChat | null };
  "ai.chats.send": {
    payload: { id: string | null; text: string; options: AiChatOptions };
    result: AiChat;
  };
  "ai.chats.stop": { payload: { id: string }; result: void };
  "ai.chats.decide": {
    payload: { id: string; itemId: string; decision: AiDecision };
    result: void;
  };
  "ai.chats.rename": {
    payload: { id: string; title: string };
    result: void;
  };
  "ai.chats.remove": { payload: { id: string }; result: void };
}

/** Instance ids name files and settings, so they stay plain. */
export const AI_INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** `codex`, then `codex_2`, `codex_3`… */
export function nextInstanceId(
  driver: AiDriverId,
  taken: readonly string[],
): string {
  const used = new Set(taken.map((id) => id.toLowerCase()));
  if (!used.has(driver)) return driver;
  let n = 2;
  while (used.has(`${driver}_${n}`)) n += 1;
  return `${driver}_${n}`;
}

export function newProvider(
  driver: AiDriverId,
  id: string,
  label = aiDriver(driver).label,
): AiProviderConfig {
  return {
    id,
    driver,
    label,
    accent: null,
    enabled: true,
    binaryPath: "",
    homePath: "",
    shadowHomePath: "",
    launchArgs: "",
    env: [],
  };
}

/**
 * A folder of its own for a second account of one tool. Without it, signing in
 * would replace the first account. Empty when the tool has no such setting.
 */
export function ownHome(
  driver: AiDriverId,
  id: string,
): Pick<AiProviderConfig, "homePath" | "shadowHomePath"> {
  const { home, shadowHome } = aiDriver(driver);
  const folder = home ? `${home.placeholder}-opendram/${id}` : "";
  return shadowHome
    ? { homePath: "", shadowHomePath: folder }
    : { homePath: folder, shadowHomePath: "" };
}

/** Names that usually hold credentials are masked unless the user says no. */
export function looksSecret(name: string): boolean {
  return /KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL|AUTH/i.test(name);
}
