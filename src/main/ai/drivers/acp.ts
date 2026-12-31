import type { AiChatItem, AiModel, AiToolKind } from "../../../shared/ai.ts";
import { AiError } from "../errors.ts";
import { RpcError, RpcProcess } from "../json-rpc.ts";
import { runTool } from "../launch.ts";
import {
  ResumeLost,
  type Driver,
  type DriverContext,
  type Session,
  type SignInFlow,
  type SignInHooks,
} from "./types.ts";
import {
  arr,
  clip,
  describeInput,
  obj,
  str,
  strOrNull,
  type Json,
} from "./util.ts";

/**
 * Agent Client Protocol (https://agentclientprotocol.com), spoken by Cursor,
 * Grok, OpenCode and Antigravity.
 */
export interface AcpFlavour {
  args: string[];
  /** Words after the user's launch arguments (a trailing subcommand). */
  tail?: string[];
  /** Sign-in methods that finish without opening anything. */
  quietAuth: string[];
  /** Signed-in check for tools that only fail once a chat starts. */
  status?: { args: string[]; signedOut: RegExp };
  signIn: ((ctx: DriverContext, hooks: SignInHooks) => SignInFlow) | null;
  signOutArgs: string[] | null;
  env?: Record<string, string>;
}

const AUTH_REQUIRED = -32000;

interface Opened {
  rpc: RpcProcess;
  hello: Json;
}

async function start(
  flavour: AcpFlavour,
  ctx: DriverContext,
  cwd: string,
): Promise<Opened> {
  const rpc = new RpcProcess(
    {
      ...ctx.target,
      env: { ...ctx.target.env, ...flavour.env },
    },
    [...flavour.args, ...ctx.target.extraArgs, ...(flavour.tail ?? [])],
    cwd,
    { jsonrpc: true },
  );
  try {
    const hello = await rpc.request("initialize", {
      protocolVersion: 1,
      clientInfo: {
        name: "open_dram",
        title: "Open Dram",
        version: ctx.appVersion,
      },
      // The tool works on files itself; Open Dram lends it nothing.
      clientCapabilities: {
        fs: { readTextFile: false, writeTextFile: false },
        terminal: false,
      },
    });
    return { rpc, hello };
  } catch (err) {
    rpc.close();
    throw err;
  }
}

/** Signs in with stored credentials when the tool wants that done first. */
async function quietAuthenticate(
  flavour: AcpFlavour,
  { rpc, hello }: Opened,
): Promise<void> {
  const offered = arr(hello["authMethods"]).map((m) => str(m["id"]));
  const methodId = flavour.quietAuth.find((id) => offered.includes(id));
  if (methodId) await rpc.request("authenticate", { methodId });
}

async function newSession(
  flavour: AcpFlavour,
  opened: Opened,
  cwd: string,
): Promise<Json> {
  const make = () =>
    opened.rpc.request("session/new", { cwd, mcpServers: [] }, 60_000);
  try {
    return await make();
  } catch (err) {
    if (!(err instanceof RpcError) || err.code !== AUTH_REQUIRED) throw err;
    try {
      await quietAuthenticate(flavour, opened);
      return await make();
    } catch (again) {
      if (again instanceof RpcError)
        throw new AiError("SIGNED_OUT", again.message);
      throw again;
    }
  }
}

/** Model picker as a session config option, or the older `models` field. */
function modelOption(session: Json): Json | undefined {
  return arr(session["configOptions"]).find(
    (o) => o["category"] === "model" || o["id"] === "model",
  );
}

export function readModels(session: Json, hello: Json): AiModel[] {
  const option = modelOption(session);
  if (option) {
    const flat = arr(option["options"]).flatMap((o) =>
      Array.isArray(o["options"]) ? arr(o["options"]) : [o],
    );
    return flat.map((o) => ({
      id: str(o["value"]),
      name: str(o["name"]) || str(o["value"]),
      efforts: [],
      defaultEffort: null,
      isDefault: o["value"] === option["currentValue"],
    }));
  }
  const state = Object.keys(obj(session["models"])).length
    ? obj(session["models"])
    : obj(obj(hello["_meta"])["modelState"]);
  return arr(state["availableModels"]).map((m) => ({
    id: str(m["modelId"]),
    name: str(m["name"]) || str(m["modelId"]),
    efforts: [],
    defaultEffort: null,
    isDefault: m["modelId"] === state["currentModelId"],
  }));
}

function kindOf(raw: unknown): AiToolKind {
  switch (raw) {
    case "execute":
      return "command";
    case "edit":
    case "delete":
    case "move":
      return "edit";
    case "read":
      return "read";
    case "search":
    case "fetch":
      return "search";
    default:
      return "other";
  }
}

function contentText(content: unknown): string {
  return arr(content)
    .map((c) => {
      if (c["type"] === "diff")
        return `${str(c["path"])}\n${str(c["newText"])}`;
      return str(obj(c["content"])["text"]);
    })
    .filter(Boolean)
    .join("\n");
}

type ToolItem = Omit<Extract<AiChatItem, { type: "tool" }>, "at">;

/** Merges one `tool_call` or `tool_call_update` into the row shown so far. */
export function mergeToolCall(
  before: ToolItem | undefined,
  update: Json,
): ToolItem {
  const status = str(update["status"]);
  const input = obj(update["rawInput"]);
  const places = arr(update["locations"])
    .map((l) => str(l["path"]))
    .join("\n");
  const text = contentText(update["content"]);
  return {
    id: str(update["toolCallId"]),
    type: "tool",
    kind: update["kind"] ? kindOf(update["kind"]) : (before?.kind ?? "other"),
    title: str(update["title"]) || (before?.title ?? ""),
    detail: describeInput(input) || places || (before?.detail ?? ""),
    output: text ? clip(text) : (before?.output ?? ""),
    status:
      status === "completed"
        ? "done"
        : status === "failed"
          ? before?.status === "declined"
            ? "declined"
            : "failed"
          : (before?.status ?? "running"),
  };
}

const READ_ONLY_MODE = /^(ask|plan|read.?only)$/i;

export function acpDriver(flavour: AcpFlavour): Driver {
  return {
    async probe(ctx) {
      const opened = await start(flavour, ctx, ctx.scratch);
      const { rpc, hello } = opened;
      try {
        const version = strOrNull(obj(hello["agentInfo"])["version"]);
        if (flavour.status) {
          const run = await runTool(
            ctx.target,
            flavour.status.args,
            ctx.scratch,
          );
          if (flavour.status.signedOut.test(`${run.stdout}\n${run.stderr}`))
            return { version, signedIn: false, account: null, models: [] };
        }
        let session: Json = {};
        try {
          session = await newSession(flavour, opened, ctx.scratch);
        } catch (err) {
          if (err instanceof AiError && err.code === "SIGNED_OUT")
            return { version, signedIn: false, account: null, models: [] };
          // Slow start (an offline model catalogue): the tool itself works.
          if (!(err instanceof AiError && err.code === "TOOL_TIMEOUT"))
            throw err;
        }
        return {
          version,
          signedIn: true,
          account: null,
          models: readModels(session, hello),
        };
      } finally {
        rpc.close();
      }
    },

    signIn: flavour.signIn,

    signOut: flavour.signOutArgs
      ? async (ctx) => {
          const run = await runTool(
            ctx.target,
            flavour.signOutArgs!,
            ctx.scratch,
          );
          if (run.code !== 0)
            throw new AiError("SIGN_OUT_FAILED", run.stderr || run.stdout);
        }
      : null,

    async open(ctx, options, sink) {
      const opened = await start(flavour, ctx, options.cwd);
      const { rpc, hello } = opened;
      let sessionId = "";
      /** False while an old chat is replayed; the app already shows it. */
      let live = false;
      let stopping = false;
      let part: { id: string; type: "assistant" | "reasoning" } | null = null;
      let parts = 0;
      const tools = new Map<string, ToolItem>();

      const say = (type: "assistant" | "reasoning", text: string) => {
        if (!text) return;
        if (part?.type !== type)
          part = { id: `${sessionId}:${Date.now()}:${parts++}`, type };
        sink.delta(part.id, text, type);
      };

      rpc.handlers = {
        onNotification(method, params) {
          if (method !== "session/update" || !live) return;
          if (params["sessionId"] !== sessionId) return;
          const update = obj(params["update"]);
          switch (update["sessionUpdate"]) {
            case "agent_message_chunk":
              say("assistant", str(obj(update["content"])["text"]));
              break;
            case "agent_thought_chunk":
              say("reasoning", str(obj(update["content"])["text"]));
              break;
            case "tool_call":
            case "tool_call_update": {
              const id = str(update["toolCallId"]);
              const item = mergeToolCall(tools.get(id), update);
              tools.set(id, item);
              part = null;
              sink.item(item);
              break;
            }
          }
        },
        async onRequest(method, params) {
          if (method !== "session/request_permission")
            throw new Error("not supported by Open Dram");
          const call = obj(params["toolCall"]);
          const id = str(call["toolCallId"]);
          const item = mergeToolCall(tools.get(id), call);
          const choices = arr(params["options"]);
          const pick = (...kinds: string[]) =>
            kinds
              .map((k) => choices.find((o) => o["kind"] === k))
              .find(Boolean)?.["optionId"];
          const always = pick("allow_always");
          const decision =
            options.access === "read"
              ? "decline"
              : options.access === "edit" && item.kind === "edit"
                ? "once"
                : await sink.approve({
                    kind: item.kind,
                    title: item.title,
                    detail: clip(
                      [item.detail, item.output].filter(Boolean).join("\n"),
                    ),
                    canAllowSession: always !== undefined,
                  });
          const optionId =
            decision === "decline"
              ? pick("reject_once", "reject_always")
              : decision === "session"
                ? always
                : pick("allow_once");
          if (decision === "decline") {
            const declined: ToolItem = { ...item, status: "declined" };
            tools.set(id, declined);
            sink.item(declined);
          }
          return {
            outcome:
              optionId === undefined
                ? { outcome: "cancelled" }
                : { outcome: "selected", optionId },
          };
        },
      };

      try {
        let session: Json;
        if (options.resumeId) {
          const can = obj(hello["agentCapabilities"]);
          const method = obj(can["sessionCapabilities"])["resume"]
            ? "session/resume"
            : can["loadSession"] === true
              ? "session/load"
              : null;
          if (!method) throw new ResumeLost();
          sessionId = options.resumeId;
          try {
            await quietAuthenticate(flavour, opened).catch(() => {});
            session = await rpc.request(
              method,
              { sessionId, cwd: options.cwd, mcpServers: [] },
              60_000,
            );
          } catch (err) {
            if (err instanceof RpcError) throw new ResumeLost();
            throw err;
          }
        } else {
          session = await newSession(flavour, opened, options.cwd);
          sessionId = str(session["sessionId"]);
        }

        if (options.model) {
          const option = modelOption(session);
          if (option)
            await rpc.request("session/set_config_option", {
              sessionId,
              configId: str(option["id"]),
              value: options.model,
            });
          else
            await rpc.request("session/set_model", {
              sessionId,
              modelId: options.model,
            });
        }
        if (options.access === "read") {
          const mode = arr(obj(session["modes"])["availableModes"])
            .map((m) => str(m["id"]))
            .find((id) => READ_ONLY_MODE.test(id));
          // Extra care only: every permission request is refused anyway.
          if (mode)
            await rpc
              .request("session/set_mode", { sessionId, modeId: mode })
              .catch(() => {});
        }
      } catch (err) {
        rpc.close();
        throw err;
      }
      live = true;

      const session: Session = {
        resumeId: sessionId,
        instructed: false,
        get alive() {
          return rpc.tool.running;
        },
        async send(text) {
          stopping = false;
          part = null;
          try {
            const result = await rpc.request(
              "session/prompt",
              { sessionId, prompt: [{ type: "text", text }] },
              0,
            );
            if (result["stopReason"] === "refusal")
              throw new AiError("TURN_REFUSED");
          } catch (err) {
            if (stopping) return;
            if (err instanceof RpcError)
              throw new AiError(
                err.code === AUTH_REQUIRED ? "SIGNED_OUT" : "TURN_FAILED",
                err.message,
              );
            throw err;
          }
        },
        interrupt() {
          stopping = true;
          rpc.notify("session/cancel", { sessionId });
        },
        close: () => rpc.close(),
      };
      return session;
    },
  };
}
