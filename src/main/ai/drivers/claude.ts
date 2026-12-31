import { randomUUID } from "node:crypto";
import type { AiAccess } from "../../../shared/ai.ts";
import { AiError } from "../errors.ts";
import { ToolProcess, runTool } from "../launch.ts";
import {
  ResumeLost,
  type Driver,
  type DriverContext,
  type Session,
} from "./types.ts";
import {
  arr,
  clip,
  cliSignIn,
  describeInput,
  obj,
  str,
  strOrNull,
  toolKind,
  type Json,
} from "./util.ts";

/**
 * Claude Code: `claude -p` with stream-json on both sides, the same control
 * messages the official Agent SDK uses.
 */
const STREAM_ARGS = [
  "-p",
  "--input-format",
  "stream-json",
  "--output-format",
  "stream-json",
  "--verbose",
  "--include-partial-messages",
  "--permission-prompt-tool",
  "stdio",
  // A vault can come from someone else. Only the user's own settings and
  // servers load, never hooks or MCP servers found inside the folder.
  "--setting-sources",
  "user",
  "--strict-mcp-config",
];

const SIGN_IN_HOSTS = /(^|\.)(claude\.ai|claude\.com|anthropic\.com)$/;

function accessArgs(access: AiAccess): string[] {
  switch (access) {
    case "read":
      return ["--permission-mode", "default", "--tools", "Read,Glob,Grep"];
    case "ask":
      return ["--permission-mode", "default"];
    case "edit":
      return ["--permission-mode", "acceptEdits"];
  }
}

type Control = (request: Json) => Promise<Json>;

/** Starts the stream and wires the control channel. */
function connect(
  ctx: DriverContext,
  args: string[],
  cwd: string,
  onMessage: (message: Json) => void,
): { tool: ToolProcess; control: Control; write: (message: Json) => void } {
  const waiting = new Map<
    string,
    { resolve: (v: Json) => void; reject: (e: Error) => void }
  >();
  const tool = new ToolProcess(
    ctx.target,
    [...STREAM_ARGS, ...args, ...ctx.target.extraArgs],
    cwd,
    (line) => {
      let message: Json;
      try {
        message = obj(JSON.parse(line));
      } catch {
        return;
      }
      if (message["type"] !== "control_response") return onMessage(message);
      const response = obj(message["response"]);
      const id = str(response["request_id"]);
      const waiter = waiting.get(id);
      waiting.delete(id);
      if (response["subtype"] === "success")
        waiter?.resolve(obj(response["response"]));
      else waiter?.reject(new Error(str(response["error"])));
    },
  );
  void tool.done.then(() => {
    for (const w of waiting.values())
      w.reject(new AiError("TOOL_STOPPED", tool.errorOutput));
    waiting.clear();
  });
  const write = (message: Json) => tool.write(`${JSON.stringify(message)}\n`);
  const control: Control = (request) =>
    new Promise((resolve, reject) => {
      if (!tool.running)
        return reject(new AiError("TOOL_STOPPED", tool.errorOutput));
      const id = randomUUID();
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new AiError("TOOL_TIMEOUT", str(request["subtype"])));
      }, 45_000);
      waiting.set(id, {
        resolve: (v) => (clearTimeout(timer), resolve(v)),
        reject: (e) => (clearTimeout(timer), reject(e)),
      });
      write({ type: "control_request", request_id: id, request });
    });
  return { tool, control, write };
}

/** Text of a tool result, which is a string or a list of blocks. */
function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  return arr(content)
    .map((block) => str(block["text"]))
    .filter(Boolean)
    .join("\n");
}

export const claude: Driver = {
  async probe(ctx) {
    const [versionRun, statusRun] = await Promise.all([
      runTool(ctx.target, ["--version"], ctx.scratch),
      runTool(ctx.target, ["auth", "status"], ctx.scratch),
    ]);
    const version = /\d+\.\d+\.\d+\S*/.exec(versionRun.stdout)?.[0] ?? null;
    let status: Json = {};
    try {
      status = obj(JSON.parse(statusRun.stdout));
    } catch {
      if (!version)
        throw new AiError("TOOL_FAILED", versionRun.stderr || statusRun.stderr);
    }
    const signedIn = status["loggedIn"] === true;
    if (!signedIn) return { version, signedIn, account: null, models: [] };

    const { tool, control } = connect(
      ctx,
      ["--permission-mode", "default"],
      ctx.scratch,
      () => {},
    );
    try {
      const hello = await control({ subtype: "initialize" });
      const account = obj(hello["account"]);
      const plan =
        strOrNull(status["subscriptionType"]) ??
        strOrNull(account["subscriptionType"]);
      return {
        version,
        signedIn,
        account: {
          email: strOrNull(status["email"]) ?? strOrNull(account["email"]),
          plan,
          apiKey: /api.?key/i.test(str(status["authMethod"])),
        },
        models: arr(hello["models"]).map((m) => ({
          id: str(m["value"]),
          name: str(m["displayName"]) || str(m["value"]),
          efforts: Array.isArray(m["supportedEffortLevels"])
            ? m["supportedEffortLevels"].map(str).filter(Boolean)
            : [],
          defaultEffort: null,
          isDefault: m["value"] === "default",
        })),
      };
    } finally {
      tool.kill();
    }
  },

  signIn: (ctx, hooks) =>
    cliSignIn(ctx, hooks, {
      args: ["auth", "login", "--claudeai"],
      hosts: SIGN_IN_HOSTS,
      needsCode: true,
      opensBrowser: false,
      // Claude reads this as "no browser here": it prints its link and takes
      // the code, and Open Dram opens the page once.
      env: { BROWSER: "true" },
    }),

  async signOut(ctx) {
    const run = await runTool(ctx.target, ["auth", "logout"], ctx.scratch);
    if (run.code !== 0)
      throw new AiError("SIGN_OUT_FAILED", run.stderr || run.stdout);
  },

  async open(ctx, options, sink) {
    let sessionId = options.resumeId;
    let settle: ((error: Error | null) => void) | null = null;
    let stopping = false;
    let resumeFailed = false;
    /** Id of the assistant message now streaming; blocks are numbered in it. */
    let messageId = "";
    /** Text that came whole instead of streamed (a built-in reply). */
    let whole: { id: string; text: string } | null = null;
    let streamed = false;
    const abandoned = new Set<string>();
    const blockId = (index: unknown) => `${messageId}:${Number(index)}`;
    /** Tool calls by id, so a result can complete the same row. */
    const calls = new Map<string, { name: string; input: Json }>();

    const toolItem = (
      id: string,
      output: string,
      status: "running" | "done" | "failed" | "declined",
    ) => {
      const call = calls.get(id);
      if (!call) return;
      sink.item({
        id,
        type: "tool",
        kind: toolKind(call.name),
        title: call.name,
        detail: describeInput(call.input),
        output: clip(output),
        status,
      });
    };

    async function onControl(message: Json): Promise<void> {
      const request = obj(message["request"]);
      const id = str(message["request_id"]);
      const reply = (response: Json) =>
        link.write({
          type: "control_response",
          response: { subtype: "success", request_id: id, response },
        });
      if (request["subtype"] !== "can_use_tool") {
        link.write({
          type: "control_response",
          response: {
            subtype: "error",
            request_id: id,
            error: "not supported by Open Dram",
          },
        });
        return;
      }
      const input = obj(request["input"]);
      const name = str(request["tool_name"]);
      const toolUseId = str(request["tool_use_id"]);
      // Questions and plan approvals need screens Open Dram does not have.
      if (name === "AskUserQuestion" || name === "ExitPlanMode") {
        reply({
          behavior: "deny",
          message:
            "Ask in a normal message instead; the user will answer there.",
        });
        return;
      }
      const suggestions = Array.isArray(request["permission_suggestions"])
        ? request["permission_suggestions"]
            .map(obj)
            // Never write a lasting rule into the user's own settings.
            .map((s) => ({ ...s, destination: "session" }))
        : [];
      const before = str(input["old_string"]);
      const after = str(input["new_string"]) || str(input["content"]);
      const change = [
        before && before.replace(/^/gm, "- "),
        after && after.replace(/^/gm, "+ "),
      ]
        .filter(Boolean)
        .join("\n");
      const decision =
        options.access === "read"
          ? "decline"
          : await sink.approve({
              kind: toolKind(name),
              title: name,
              detail: clip(
                [describeInput(input), change].filter(Boolean).join("\n"),
              ),
              canAllowSession: suggestions.length > 0,
            });
      if (decision === "decline") {
        if (toolUseId) abandoned.add(toolUseId);
        reply({
          behavior: "deny",
          message: "The user declined this action.",
        });
        return;
      }
      reply({
        behavior: "allow",
        updatedInput: input,
        ...(decision === "session" ? { updatedPermissions: suggestions } : {}),
      });
    }

    function onStream(event: Json): void {
      switch (event["type"]) {
        case "message_start":
          messageId = str(obj(event["message"])["id"]);
          streamed = true;
          break;
        case "content_block_delta": {
          const delta = obj(event["delta"]);
          if (delta["type"] === "text_delta")
            sink.delta(
              blockId(event["index"]),
              str(delta["text"]),
              "assistant",
            );
          if (delta["type"] === "thinking_delta")
            sink.delta(
              blockId(event["index"]),
              str(delta["thinking"]),
              "reasoning",
            );
          break;
        }
      }
    }

    const link = connect(
      ctx,
      [
        ...accessArgs(options.access),
        ...(options.model ? ["--model", options.model] : []),
        ...(options.effort ? ["--effort", options.effort] : []),
        ...(options.resumeId ? ["--resume", options.resumeId] : []),
      ],
      options.cwd,
      (message) => {
        // Sub-agents report through their parent's tool row.
        if (message["parent_tool_use_id"]) return;
        switch (message["type"]) {
          case "system":
            if (message["subtype"] === "init")
              sessionId = str(message["session_id"]) || sessionId;
            break;
          case "stream_event":
            onStream(obj(message["event"]));
            break;
          case "assistant":
            for (const block of arr(obj(message["message"])["content"])) {
              if (block["type"] === "text" && !streamed)
                whole = {
                  id: str(message["uuid"]) || randomUUID(),
                  text: str(block["text"]),
                };
              if (block["type"] !== "tool_use") continue;
              const id = str(block["id"]);
              calls.set(id, {
                name: str(block["name"]),
                input: obj(block["input"]),
              });
              toolItem(id, "", "running");
            }
            break;
          case "user":
            for (const block of arr(obj(message["message"])["content"])) {
              if (block["type"] !== "tool_result") continue;
              const id = str(block["tool_use_id"]);
              toolItem(
                id,
                resultText(block["content"]),
                abandoned.has(id)
                  ? "declined"
                  : block["is_error"] === true
                    ? "failed"
                    : "done",
              );
            }
            break;
          case "control_request":
            void onControl(message);
            break;
          case "result": {
            const failed =
              message["is_error"] === true ||
              str(message["subtype"]).startsWith("error");
            const errors = Array.isArray(message["errors"])
              ? message["errors"].map(str).join("\n")
              : "";
            if (/No conversation found/i.test(errors)) resumeFailed = true;
            // A failed turn repeats its text as the error.
            if (whole && !failed) sink.item({ ...whole, type: "assistant" });
            settle?.(
              failed && !stopping
                ? new AiError("TURN_FAILED", str(message["result"]) || errors)
                : null,
            );
            break;
          }
        }
      },
    );
    void link.tool.done.then(() => {
      if (/No conversation found/i.test(link.tool.errorOutput))
        resumeFailed = true;
      settle?.(
        resumeFailed
          ? new ResumeLost()
          : new AiError("TOOL_STOPPED", link.tool.errorOutput),
      );
    });

    try {
      await link.control({
        subtype: "initialize",
        appendSystemPrompt: options.instructions,
      });
    } catch (err) {
      link.tool.kill();
      if (
        options.resumeId &&
        (resumeFailed || /No conversation found/i.test(link.tool.errorOutput))
      )
        throw new ResumeLost();
      throw err;
    }

    const session: Session = {
      get resumeId() {
        return sessionId;
      },
      instructed: true,
      get alive() {
        return link.tool.running;
      },
      send(text) {
        stopping = false;
        streamed = false;
        whole = null;
        return new Promise<void>((resolve, reject) => {
          settle = (error) => {
            settle = null;
            if (!error) resolve();
            else reject(resumeFailed ? new ResumeLost() : error);
          };
          if (!link.tool.running)
            return settle(new AiError("TOOL_STOPPED", link.tool.errorOutput));
          link.write({
            type: "user",
            message: { role: "user", content: text },
          });
        });
      },
      interrupt() {
        stopping = true;
        void link.control({ subtype: "interrupt" }).catch(() => {});
      },
      close: () => link.tool.kill(),
    };
    return session;
  },
};
