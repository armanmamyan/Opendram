import { randomUUID } from "node:crypto";
import type { AiDecision } from "../../../shared/ai.ts";
import { AiError } from "../errors.ts";
import { RpcError, RpcProcess } from "../json-rpc.ts";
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
  toolKind,
  type Json,
} from "./util.ts";

/** Muse Code: `muse serve`, JSON-RPC as published in `@muse-code/sdk`. */
async function start(ctx: DriverContext, cwd: string, readOnly: boolean) {
  const rpc = new RpcProcess(
    ctx.target,
    [
      "serve",
      "--trust-workspace",
      ...(readOnly ? ["--disable-shell", "--disable-write"] : []),
      ...ctx.target.extraArgs,
    ],
    cwd,
    { jsonrpc: true },
  );
  try {
    const hello = await rpc.request("initialize", {
      clientInfo: { name: "open_dram", version: ctx.appVersion },
      capabilities: { requestedCapabilities: [] },
    });
    rpc.notify("initialized");
    return { rpc, hello };
  } catch (err) {
    rpc.close();
    throw err;
  }
}

/** Every changing call carries an id, so a repeat is never applied twice. */
const command = (rpc: RpcProcess, method: string, params: Json) =>
  rpc.request(method, { ...params, commandId: randomUUID() });

/** Muse's own name for "a person answers every request". */
const PROFILE = ":ask-me";

function toItem(item: Json): SinkItem | null {
  const id = str(item["itemId"]);
  switch (item["kind"]) {
    case "agentMessage":
      return { id, type: "assistant", text: str(item["text"]) };
    case "reasoning": {
      const summary = Array.isArray(item["summary"]) ? item["summary"] : [];
      return {
        id,
        type: "reasoning",
        text: summary.map(str).join("\n\n") || str(item["text"]),
      };
    }
    case "toolCall":
    case "webSearch": {
      const name = str(item["tool"]) || str(item["kind"]);
      let input: Json = {};
      try {
        input = obj(JSON.parse(str(item["args"])));
      } catch {
        // Arguments are still streaming.
      }
      const raw = str(item["status"]);
      return {
        id,
        type: "tool",
        kind: toolKind(name),
        title: name,
        detail: str(item["commandText"]) || describeInput(input),
        output: clip(str(item["visibleOutput"])),
        status:
          raw === "completed"
            ? "done"
            : raw === "rejected"
              ? "declined"
              : raw === "inProgress" || !raw
                ? "running"
                : "failed",
      };
    }
    default:
      return null;
  }
}

export const muse: Driver = {
  async probe(ctx) {
    const { rpc, hello } = await start(ctx, ctx.scratch, true);
    try {
      const list = await rpc.request("model/list");
      const info = obj(hello["serverInfo"] ?? hello["hostInfo"]);
      const models = arr(list["models"]).map((m) => ({
        id: str(m["modelId"]),
        name: str(m["displayLabel"]) || str(m["modelId"]),
        efforts: arr(m["reasoningEffortVariants"])
          .map((v) => str(v["tier"]))
          .filter(Boolean),
        defaultEffort: strOrNull(m["defaultReasoningEffort"]),
        isDefault: m["isDefault"] === true,
      }));
      return {
        version: strOrNull(info["version"]),
        signedIn: models.length > 0,
        account: null,
        models,
      };
    } finally {
      rpc.close();
    }
  },

  signIn: null,
  signOut: null,

  async open(ctx, options, sink) {
    const { rpc } = await start(ctx, options.cwd, options.access === "read");
    let sessionId = options.resumeId ?? "";
    try {
      if (options.resumeId) {
        await command(rpc, "session/resume", {
          sessionId,
          permissionProfile: PROFILE,
        }).catch((err: unknown) => {
          throw err instanceof RpcError ? new ResumeLost() : err;
        });
      } else {
        const opened = await command(rpc, "session/start", {
          workspaceRoot: options.cwd,
          providerId: "meta",
          approvalMode:
            options.access === "read" ? "denyUnmatched" : "promptUnmatched",
          permissionProfile: PROFILE,
          ...(options.model ? { modelId: options.model } : {}),
        });
        sessionId = str(obj(opened["session"])["sessionId"]);
      }
    } catch (err) {
      rpc.close();
      throw err;
    }

    let turnId: string | null = null;
    let stopping = false;
    let settle: ((error: Error | null) => void) | null = null;
    const kinds = new Map<string, "assistant" | "reasoning" | "tool">();

    /**
     * A command joined from several parts is approved part by part. The user
     * has seen all of it, so their one answer covers the later parts.
     */
    const answers = new Map<string, AiDecision>();
    const answered = new Set<string>();

    async function approval(params: Json): Promise<void> {
      const approvalId = str(params["approvalId"]);
      const stage = `${approvalId}:${JSON.stringify(params["currentRequirementId"])}`;
      if (answered.has(stage)) return;
      answered.add(stage);
      const choices = arr(params["availableChoices"]);
      const pick = (decision: string) =>
        str(choices.find((c) => c["decision"] === decision)?.["choiceId"]);
      const subject = obj(params["subject"]);
      const kind = toolKind(str(params["toolName"]) || str(subject["kind"]));
      const session = pick("approvedForSession");
      const decision =
        options.access === "read"
          ? "decline"
          : options.access === "edit" && kind === "edit"
            ? "once"
            : (answers.get(approvalId) ??
              (await sink.approve({
                kind,
                title: str(params["toolName"]),
                detail: clip(
                  str(subject["command"]) ||
                    str(subject["path"]) ||
                    str(subject["host"]) ||
                    str(params["rawArgs"]),
                ),
                canAllowSession: Boolean(session),
              })));
      answers.set(approvalId, decision);
      const choiceId =
        decision === "once"
          ? pick("approved")
          : decision === "session"
            ? session
            : pick("denied") || pick("abort");
      await command(rpc, "approval/decide", {
        sessionId,
        approvalId,
        requirementId: params["currentRequirementId"],
        choiceId,
      }).catch(() => {});
    }

    function onNotification(method: string, params: Json): void {
      if (params["sessionId"] && params["sessionId"] !== sessionId) return;
      switch (method) {
        case "item/started":
        case "item/updated":
        case "item/completed": {
          const item = toItem(obj(params["item"]));
          if (!item) break;
          kinds.set(item.id, item.type);
          if (!("text" in item) || item.text) sink.item(item);
          break;
        }
        case "item/delta": {
          const id = str(params["itemId"]);
          const kind = kinds.get(id) ?? "assistant";
          if (kind === "tool") sink.output(id, str(params["delta"]));
          else sink.delta(id, str(params["delta"]), kind);
          break;
        }
        case "approval/requested":
          void approval(params);
          break;
        case "approval/updated":
          if (answers.has(str(params["approvalId"]))) void approval(params);
          break;
        case "turn/completed": {
          if (turnId && params["turnId"] !== turnId) break;
          const failed = params["terminal"] === "failed" && !stopping;
          settle?.(
            failed
              ? new AiError("TURN_FAILED", str(obj(params["error"])["message"]))
              : null,
          );
          break;
        }
      }
    }
    rpc.handlers = {
      onNotification,
      async onRequest(method, params) {
        if (!/^approval\/request/.test(method))
          throw new Error("not supported by Open Dram");
        void approval(params);
        return {};
      },
    };
    void rpc.tool.done.then(() =>
      settle?.(new AiError("TOOL_STOPPED", rpc.tool.errorOutput)),
    );

    const stop = () => {
      if (turnId)
        void command(rpc, "turn/interrupt", { sessionId, turnId }).catch(
          () => {},
        );
    };
    const session: Session = {
      resumeId: sessionId,
      instructed: false,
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
        const begun = await command(rpc, "turn/start", {
          sessionId,
          input: [{ type: "text", text }],
          ...(options.effort ? { reasoningEffort: options.effort } : {}),
        });
        turnId = str(begun["turnId"]) || str(obj(begun["turn"])["turnId"]);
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
