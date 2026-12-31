import type {
  AiAccess,
  AiAccount,
  AiChatItem,
  AiDecision,
  AiModel,
  AiProviderConfig,
  AiToolKind,
} from "../../../shared/ai.ts";
import type { LaunchTarget } from "../launch.ts";

/** A provider ready to run: program found, secrets filled in. */
export interface DriverContext {
  config: AiProviderConfig;
  target: LaunchTarget;
  /** An empty private folder for probes and sign-ins. */
  scratch: string;
  appVersion: string;
}

export interface ProbeResult {
  version: string | null;
  signedIn: boolean;
  account: AiAccount | null;
  models: AiModel[];
}

export interface SignInHooks {
  /** A page to open. `opened` means the tool already opened it. */
  onUrl: (
    url: string,
    options: { needsCode: boolean; opened: boolean },
  ) => void;
}

export interface SignInFlow {
  /** Resolves once signed in; rejects with the reason otherwise. */
  done: Promise<void>;
  submitCode: (code: string) => void;
  cancel: () => void;
}

export interface SessionOptions {
  cwd: string;
  model: string | null;
  effort: string | null;
  access: AiAccess;
  /** The tool's own session to continue. */
  resumeId: string | null;
  /** How to behave inside a vault. */
  instructions: string;
}

export interface ApprovalRequest {
  kind: AiToolKind;
  title: string;
  detail: string;
  canAllowSession: boolean;
}

type WithoutTime<T> = T extends unknown ? Omit<T, "at"> : never;
/** What a session may add to a chat; main stamps the time. */
export type SinkItem = WithoutTime<
  Extract<AiChatItem, { type: "assistant" | "reasoning" | "tool" }>
>;

/** Where a session reports what happens. Item ids are the tool's own. */
export interface SessionSink {
  item: (item: SinkItem) => void;
  delta: (
    itemId: string,
    text: string,
    type: "assistant" | "reasoning",
  ) => void;
  output: (itemId: string, text: string) => void;
  approve: (request: ApprovalRequest) => Promise<AiDecision>;
}

export interface Session {
  /** The id to resume with later; may only be known after the first turn. */
  readonly resumeId: string | null;
  /** True when the tool took `instructions` itself. */
  readonly instructed: boolean;
  /** Runs one turn. Resolves when the tool is done. */
  send: (text: string) => Promise<void>;
  interrupt: () => void;
  close: () => void;
  readonly alive: boolean;
}

export interface Driver {
  probe: (ctx: DriverContext) => Promise<ProbeResult>;
  /** Null when the tool only signs in from a terminal. */
  signIn: ((ctx: DriverContext, hooks: SignInHooks) => SignInFlow) | null;
  /** Null when a key is passed as an environment variable instead. */
  saveApiKey?: (ctx: DriverContext, key: string) => Promise<void>;
  signOut: ((ctx: DriverContext) => Promise<void>) | null;
  /** Throws ResumeLost when the earlier session is gone. */
  open: (
    ctx: DriverContext,
    options: SessionOptions,
    sink: SessionSink,
  ) => Promise<Session>;
}

/** The tool no longer knows the session; the caller starts a new one. */
export class ResumeLost extends Error {
  constructor() {
    super("session not found");
    this.name = "ResumeLost";
  }
}
