import { randomUUID } from "node:crypto";
import { AiError } from "../errors.ts";
import { ToolProcess, runTool } from "../launch.ts";
import type { Driver, DriverContext, Session } from "./types.ts";
import {
  arr,
  clip,
  describeInput,
  obj,
  str,
  toolKind,
  type Json,
} from "./util.ts";

/** Pi: `pi --mode rpc`, one JSON record per line. https://pi.dev */
function connect(
  ctx: DriverContext,
  args: string[],
  cwd: string,
  onEvent: (event: Json) => void,
) {
  const waiting = new Map<
    string,
    { resolve: (v: Json) => void; reject: (e: Error) => void }
  >();
  const tool = new ToolProcess(
    ctx.target,
    // --no-approve: extensions inside the vault are never loaded.
    ["--mode", "rpc", "--no-approve", ...args, ...ctx.target.extraArgs],
    cwd,
    (line) => {
      let event: Json;
      try {
        event = obj(JSON.parse(line));
      } catch {
        return;
      }
      if (event["type"] === "extension_ui_request") {
        // Dialogs of the user's extensions have no place here: cancel them.
        if (/^(select|confirm|input|editor)$/.test(str(event["method"])))
          tool.write(
            `${JSON.stringify({ type: "extension_ui_response", id: event["id"], cancelled: true })}\n`,
          );
        return;
      }
      if (event["type"] !== "response") return onEvent(event);
      const waiter = waiting.get(str(event["id"]));
      waiting.delete(str(event["id"]));
      if (event["success"] === true) waiter?.resolve(obj(event["data"]));
      else waiter?.reject(new AiError("TURN_FAILED", str(event["error"])));
    },
  );
  void tool.done.then(() => {
    for (const w of waiting.values())
      w.reject(new AiError("TOOL_STOPPED", tool.errorOutput));
    waiting.clear();
  });
  const command = (type: string, fields: Json = {}) =>
    new Promise<Json>((resolve, reject) => {
      if (!tool.running)
        return reject(new AiError("TOOL_STOPPED", tool.errorOutput));
      const id = randomUUID();
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new AiError("TOOL_TIMEOUT", type));
      }, 45_000);
      waiting.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      tool.write(`${JSON.stringify({ id, type, ...fields })}\n`);
    });
  return { tool, command };
}

const EFFORTS = ["off", "low", "medium", "high"];

export const pi: Driver = {
  async probe(ctx) {
    const version = await runTool(ctx.target, ["--version"], ctx.scratch);
    const { tool, command } = connect(
      ctx,
      ["--no-session"],
      ctx.scratch,
      () => {},
    );
    try {
      const [state, list] = [
        await command("get_state"),
        await command("get_available_models"),
      ];
      const current = obj(state["model"]);
      const models = arr(list["models"]).map((m) => ({
        id: `${str(m["provider"])}/${str(m["id"])}`,
        name: str(m["name"]) || str(m["id"]),
        efforts: m["reasoning"] === true ? EFFORTS : [],
        defaultEffort: null,
        isDefault:
          m["id"] === current["id"] && m["provider"] === current["provider"],
      }));
      return {
        version:
          /\d+\.\d+\.\d+\S*/.exec(
            `${version.stdout}\n${version.stderr}`,
          )?.[0] ?? null,
        // Pi lists a model only when it holds credentials for its provider.
        signedIn: models.length > 0,
        account: null,
        models,
      };
    } finally {
      tool.kill();
    }
  },

  signIn: null,
  signOut: null,

  async open(ctx, options, sink) {
    const sessionId = options.resumeId ?? randomUUID();
    let settle: ((error: Error | null) => void) | null = null;
    let stopping = false;
    let failure = "";
    let message = 0;
    const calls = new Map<string, { name: string; input: Json }>();

    const { tool, command } = connect(
      ctx,
      [
        "--session-id",
        sessionId,
        // Pi has no way to ask first, so anything short of "edit" is
        // limited to tools that only read.
        ...(options.access === "edit" ? [] : ["--tools", "read,grep,find,ls"]),
      ],
      options.cwd,
      (event) => {
        switch (event["type"]) {
          case "message_start":
            message += 1;
            break;
          case "message_update": {
            const part = obj(event["assistantMessageEvent"]);
            const id = `${sessionId}:${session.turn}:${message}:${Number(part["contentIndex"] ?? 0)}`;
            if (part["type"] === "text_delta")
              sink.delta(id, str(part["delta"]), "assistant");
            if (part["type"] === "thinking_delta")
              sink.delta(id, str(part["delta"]), "reasoning");
            break;
          }
          case "message_end": {
            const ended = obj(event["message"]);
            if (ended["role"] !== "assistant") break;
            failure =
              ended["stopReason"] === "error"
                ? str(ended["errorMessage"]) || "error"
                : "";
            break;
          }
          case "tool_execution_start": {
            const id = str(event["toolCallId"]);
            const call = {
              name: str(event["toolName"]),
              input: obj(event["args"]),
            };
            calls.set(id, call);
            sink.item({
              id,
              type: "tool",
              kind: toolKind(call.name),
              title: call.name,
              detail: describeInput(call.input),
              output: "",
              status: "running",
            });
            break;
          }
          case "tool_execution_end": {
            const id = str(event["toolCallId"]);
            const call = calls.get(id);
            if (!call) break;
            const text = arr(obj(event["result"])["content"])
              .map((c) => str(c["text"]))
              .join("\n");
            sink.item({
              id,
              type: "tool",
              kind: toolKind(call.name),
              title: call.name,
              detail: describeInput(call.input),
              output: clip(text),
              status: event["isError"] === true ? "failed" : "done",
            });
            break;
          }
          case "agent_settled":
            settle?.(
              failure && !stopping ? new AiError("TURN_FAILED", failure) : null,
            );
            break;
        }
      },
    );
    void tool.done.then(() =>
      settle?.(new AiError("TOOL_STOPPED", tool.errorOutput)),
    );

    try {
      await command("get_state");
      if (options.model) {
        const at = options.model.indexOf("/");
        await command("set_model", {
          provider: options.model.slice(0, at),
          modelId: options.model.slice(at + 1),
        });
      }
      if (options.effort)
        await command("set_thinking_level", { level: options.effort });
    } catch (err) {
      tool.kill();
      throw err;
    }

    const session: Session & { turn: string } = {
      resumeId: sessionId,
      instructed: false,
      /** Keeps message ids apart between app runs of one session. */
      turn: randomUUID().slice(0, 8),
      get alive() {
        return tool.running;
      },
      async send(text) {
        stopping = false;
        failure = "";
        const finished = new Promise<void>((resolve, reject) => {
          settle = (error) => (error ? reject(error) : resolve());
        });
        finished.catch(() => {});
        await command("prompt", { message: text });
        await finished;
      },
      interrupt() {
        stopping = true;
        void command("abort").catch(() => {});
      },
      close: () => tool.kill(),
    };
    return session;
  },
};
