import { mkdirSync, readdirSync, symlinkSync } from "node:fs";
import path from "node:path";
import type { AiAccess, AiModel, AiToolStatus } from "../../../shared/ai.ts";
import { AiError } from "../errors.ts";
import { RpcProcess } from "../json-rpc.ts";
import {
  ResumeLost,
  type Driver,
  type DriverContext,
  type Session,
  type SinkItem,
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
 * Codex: `codex app-server`, JSON-RPC over stdio.
 * https://developers.openai.com/codex/app-server
 */
async function start(
  ctx: DriverContext,
  cwd: string,
): Promise<{ rpc: RpcProcess; version: string | null }> {
  const rpc = new RpcProcess(
    ctx.target,
    ["app-server", ...ctx.target.extraArgs],
    cwd,
    { jsonrpc: false },
  );
  try {
    const hello = await rpc.request("initialize", {
      clientInfo: {
        name: "open_dram",
        title: "Open Dram",
        version: ctx.appVersion,
      },
    });
    rpc.notify("initialized");
    const version = /\/(\d+\.\d+\.\d+\S*)/.exec(str(hello["userAgent"]))?.[1];
    return { rpc, version: version ?? null };
  } catch (err) {
    rpc.close();
    throw err;
  }
}

/**
 * A shadow home is a second CODEX_HOME that links to everything in the main
 * one except auth.json, so two accounts share settings and history.
 */
export function prepareShadowHome(shadow: string, home: string): void {
  if (path.resolve(shadow) === path.resolve(home))
    throw new AiError("SHADOW_HOME_SAME");
  mkdirSync(shadow, { recursive: true, mode: 0o700 });
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const present = new Set(readdirSync(shadow));
  for (const entry of readdirSync(home, { withFileTypes: true })) {
    if (entry.name === "auth.json" || present.has(entry.name)) continue;
    const from = path.join(home, entry.name);
    try {
      symlinkSync(
        from,
        path.join(shadow, entry.name),
        // Junctions need no administrator rights on Windows.
        entry.isDirectory() ? "junction" : "file",
      );
    } catch (err) {
      // Windows forbids file links without developer mode; Codex then uses
      // its defaults for that file.
      if ((err as NodeJS.ErrnoException).code !== "EPERM") throw err;
    }
  }
}

function toModels(result: Json): AiModel[] {
  return arr(result["data"])
    .filter((m) => m["hidden"] !== true)
    .map((m) => ({
      id: str(m["model"]) || str(m["id"]),
      name: str(m["displayName"]) || str(m["id"]),
      efforts: arr(m["supportedReasoningEfforts"])
        .map((e) => str(e["reasoningEffort"]))
        .filter(Boolean),
      defaultEffort: strOrNull(m["defaultReasoningEffort"]),
      isDefault: m["isDefault"] === true,
    }));
}

/** Codex's own sandbox enforces each mode; approvals sit on top of it. */
const POLICY: Record<AiAccess, { approvalPolicy: string; sandbox: Json }> = {
  read: {
    approvalPolicy: "never",
    sandbox: { type: "readOnly", networkAccess: false },
  },
  ask: {
    approvalPolicy: "untrusted",
    sandbox: { type: "readOnly", networkAccess: false },
  },
  edit: {
    approvalPolicy: "on-request",
    sandbox: {
      type: "workspaceWrite",
      writableRoots: [],
      networkAccess: false,
      excludeTmpdirEnvVar: false,
      excludeSlashTmp: false,
    },
  },
};

function toolStatus(raw: string): AiToolStatus {
  if (raw === "completed") return "done";
  if (raw === "failed") return "failed";
  if (raw === "declined") return "declined";
  return "running";
}

function toItem(item: Json): SinkItem | null {
  const id = str(item["id"]);
  switch (item["type"]) {
    case "agentMessage":
    case "plan":
      return { id, type: "assistant", text: str(item["text"]) };
    case "reasoning": {
      const summary = Array.isArray(item["summary"]) ? item["summary"] : [];
      return { id, type: "reasoning", text: summary.join("\n\n") };
    }
    case "commandExecution":
      return {
        id,
        type: "tool",
        kind: "command",
        title: "",
        detail: str(item["command"]),
        output: clip(str(item["aggregatedOutput"])),
        status: toolStatus(str(item["status"])),
      };
    case "fileChange": {
      const changes = arr(item["changes"]);
      return {
        id,
        type: "tool",
        kind: "edit",
        title: "",
        detail: changes.map((c) => str(c["path"])).join("\n"),
        output: clip(changes.map((c) => str(c["diff"])).join("\n")),
        status: toolStatus(str(item["status"])),
      };
    }
    case "webSearch":
      return {
        id,
        type: "tool",
        kind: "search",
        title: "",
        detail: str(item["query"]),
        output: "",
        status: "done",
      };
    case "mcpToolCall":
    case "dynamicToolCall":
      return {
        id,
        type: "tool",
        kind: "other",
        title: [str(item["server"]), str(item["tool"])]
          .filter(Boolean)
          .join(" · "),
        detail: describeInput(obj(item["arguments"])),
        output: "",
        status: toolStatus(str(item["status"])),
      };
    default:
      return null;
  }
}

export const codex: Driver = {
  async probe(ctx) {
    const { rpc, version } = await start(ctx, ctx.scratch);
    try {
      const [read, models] = await Promise.all([
        rpc.request("account/read"),
        rpc.request("model/list").catch(() => ({})),
      ]);
      const account = read["account"] ? obj(read["account"]) : null;
      return {
        version,
        signedIn: account !== null || read["requiresOpenaiAuth"] === false,
        account: account && {
          email: strOrNull(account["email"]),
          plan: strOrNull(account["planType"]),
          apiKey: account["type"] === "apiKey",
        },
        models: toModels(models),
      };
    } finally {
      rpc.close();
    }
  },

  signIn(ctx, hooks) {
    let rpc: RpcProcess | null = null;
    let cancelled = false;
    const run = async () => {
      rpc = (await start(ctx, ctx.scratch)).rpc;
      const live = rpc;
      if (cancelled) throw new AiError("SIGN_IN_CANCELLED");
      const finished = new Promise<void>((resolve, reject) => {
        live.handlers.onNotification = (method, params) => {
          if (method !== "account/login/completed") return;
          if (params["success"] === true) resolve();
          else reject(new AiError("SIGN_IN_FAILED", str(params["error"])));
        };
        void live.tool.done.then(() =>
          reject(new AiError("SIGN_IN_FAILED", live.tool.errorOutput)),
        );
      });
      finished.catch(() => {});
      const login = await live.request("account/login/start", {
        type: "chatgpt",
      });
      const url = str(login["authUrl"]);
      if (!/^https:\/\/([a-z0-9-]+\.)*(openai|chatgpt)\.com\//.test(url))
        throw new AiError("SIGN_IN_FAILED");
      hooks.onUrl(url, { needsCode: false, opened: false });
      await finished;
    };
    return {
      done: run()
        .catch((err: unknown) => {
          throw cancelled ? new AiError("SIGN_IN_CANCELLED") : err;
        })
        .finally(() => rpc?.close()),
      submitCode: () => {},
      cancel: () => {
        cancelled = true;
        rpc?.close();
      },
    };
  },

  async saveApiKey(ctx, key) {
    const { rpc } = await start(ctx, ctx.scratch);
    try {
      await rpc.request("account/login/start", { type: "apiKey", apiKey: key });
    } finally {
      rpc.close();
    }
  },

  async signOut(ctx) {
    const { rpc } = await start(ctx, ctx.scratch);
    try {
      await rpc.request("account/logout");
    } finally {
      rpc.close();
    }
  },

  async open(ctx, options, sink) {
    const { rpc } = await start(ctx, options.cwd);
    const policy = POLICY[options.access];
    // Always read-only here: asking for a writable sandbox at thread start
    // can mark the folder as trusted in the user's own Codex settings.
    const common = {
      cwd: options.cwd,
      approvalPolicy: policy.approvalPolicy,
      sandbox: "read-only",
      developerInstructions: options.instructions,
      ...(options.model ? { model: options.model } : {}),
    };
    let threadId = "";
    try {
      const opened = options.resumeId
        ? await rpc
            .request("thread/resume", {
              ...common,
              threadId: options.resumeId,
              excludeTurns: true,
            })
            .catch((err: unknown) => {
              if (rpc.tool.running) throw new ResumeLost();
              throw err;
            })
        : await rpc.request("thread/start", common);
      threadId = str(obj(opened["thread"])["id"]);
    } catch (err) {
      rpc.close();
      throw err;
    }

    let turnId: string | null = null;
    let stopping = false;
    let settle: ((error: Error | null) => void) | null = null;
    /** Approval requests name an item; its command or diff came earlier. */
    const items = new Map<string, Json>();

    rpc.handlers = {
      onNotification(method, params) {
        // Helper agents run in threads of their own; their chatter is noise.
        if (params["threadId"] && params["threadId"] !== threadId) return;
        const itemId = str(params["itemId"]);
        switch (method) {
          case "turn/started":
            turnId = str(obj(params["turn"])["id"]) || turnId;
            break;
          case "item/started":
          case "item/completed": {
            const raw = obj(params["item"]);
            items.set(str(raw["id"]), raw);
            const item = toItem(raw);
            // Empty reasoning and message shells appear once text arrives.
            if (item && (!("text" in item) || item.text)) sink.item(item);
            break;
          }
          case "item/agentMessage/delta":
            sink.delta(itemId, str(params["delta"]), "assistant");
            break;
          case "item/reasoning/summaryTextDelta":
            sink.delta(itemId, str(params["delta"]), "reasoning");
            break;
          case "item/commandExecution/outputDelta":
            sink.output(itemId, str(params["delta"]));
            break;
          case "turn/completed": {
            const turn = obj(params["turn"]);
            const failed = turn["status"] === "failed";
            settle?.(
              failed
                ? new AiError("TURN_FAILED", str(obj(turn["error"])["message"]))
                : null,
            );
            break;
          }
        }
      },
      async onRequest(method, params) {
        const isCommand = method === "item/commandExecution/requestApproval";
        if (!isCommand && method !== "item/fileChange/requestApproval")
          throw new Error("not supported by Open Dram");
        if (options.access === "read") return { decision: "decline" };
        const known = items.get(str(params["itemId"])) ?? {};
        const changes = arr(known["changes"]);
        const reason = str(params["reason"]);
        const network = obj(params["networkApprovalContext"]);
        const detail = isCommand
          ? str(params["command"]) ||
            str(known["command"]) ||
            str(network["host"])
          : changes
              .map((c) => `${str(c["path"])}\n${str(c["diff"])}`)
              .join("\n") || str(params["grantRoot"]);
        const decision = await sink.approve({
          kind: isCommand ? "command" : "edit",
          title: reason,
          detail: clip(detail),
          canAllowSession: true,
        });
        return {
          decision:
            decision === "once"
              ? "accept"
              : decision === "session"
                ? "acceptForSession"
                : "decline",
        };
      },
    };
    void rpc.tool.done.then(() =>
      settle?.(new AiError("TOOL_STOPPED", rpc.tool.errorOutput)),
    );

    const stop = () => {
      if (turnId)
        void rpc
          .request("turn/interrupt", { threadId, turnId })
          .catch(() => {});
    };
    const session: Session = {
      resumeId: threadId,
      instructed: true,
      get alive() {
        return rpc.tool.running;
      },
      async send(text) {
        stopping = false;
        turnId = null;
        const finished = new Promise<void>((resolve, reject) => {
          settle = (error) => (error ? reject(error) : resolve());
        });
        finished.catch(() => {});
        const begun = await rpc.request("turn/start", {
          threadId,
          input: [{ type: "text", text, text_elements: [] }],
          approvalPolicy: policy.approvalPolicy,
          sandboxPolicy: policy.sandbox,
          ...(options.model ? { model: options.model } : {}),
          ...(options.effort ? { effort: options.effort } : {}),
        });
        turnId = str(obj(begun["turn"])["id"]) || turnId;
        if (stopping) stop();
        await finished;
      },
      interrupt() {
        stopping = true;
        stop();
      },
      close: () => rpc.close(),
    };
    return session;
  },
};
