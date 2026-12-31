#!/usr/bin/env node
/**
 * Stands in for the real AI tools in test/ai.test.mjs. The first argument
 * (from the provider's launch arguments or FAKE_AI) picks the protocol. A
 * message containing "write" asks for permission first; "hang" never ends;
 * "fail" fails; "env" answers with FAKE_KEY; "prompt" echoes the message.
 */
import { createInterface } from "node:readline";
import { appendFileSync } from "node:fs";

const kind = process.env.FAKE_AI;
const argv = process.argv.slice(2);
if (process.env.FAKE_LOG)
  appendFileSync(process.env.FAKE_LOG, `${JSON.stringify(argv)}\n`);
const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const waiting = new Map();
let nextId = 1000;
const input = createInterface({ input: process.stdin });
/** The user's own words, after any rules the app put first. */
const asks = (text, word) => text.split("\n\n").at(-1).includes(word);
const reply = (text) =>
  asks(text, "env")
    ? String(process.env.FAKE_KEY ?? "none")
    : asks(text, "prompt")
      ? text
      : "Hello there";

if (kind === "claude") {
  if (argv.includes("--version")) {
    console.log("9.9.9 (Claude Code)");
    process.exit();
  }
  if (argv[0] === "auth") {
    if (argv[1] === "status")
      console.log(
        JSON.stringify({
          loggedIn: !process.env.FAKE_SIGNED_OUT,
          email: "a@example.test",
          subscriptionType: "max",
        }),
      );
    if (argv[1] === "login") {
      console.log(
        "visit:\nhttps://evil.example/x\nhttps://claude.ai/oauth?x=1",
      );
      input.on("line", (code) => process.exit(code === "good-code" ? 0 : 1));
    } else process.exit();
  } else {
    if (argv.includes("--resume") && process.env.FAKE_LOST) {
      console.error("No conversation found with session ID: x");
      process.exit(1);
    }
    input.on("line", (line) => claude(JSON.parse(line)));
  }
}
function claude(m) {
  if (m.type === "control_request") {
    if (m.request.subtype === "interrupt")
      out({
        type: "result",
        subtype: "error_during_execution",
        is_error: true,
      });
    return out({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: m.request_id,
        response: {
          models: [
            { value: "default", displayName: "Default" },
            {
              value: "opus",
              displayName: "Opus",
              supportedEffortLevels: ["low"],
            },
          ],
        },
      },
    });
  }
  if (m.type === "control_response")
    return waiting.get(m.response.request_id)?.(m.response.response);
  const text = m.message.content;
  out({ type: "system", subtype: "init", session_id: "s-1" });
  const finish = () => {
    out({
      type: "stream_event",
      event: { type: "message_start", message: { id: `m${Date.now()}` } },
    });
    for (const part of reply(text).match(/[^]{1,5}/g))
      out({
        type: "stream_event",
        event: {
          type: "content_block_delta",
          index: 0,
          delta: { type: "text_delta", text: part },
        },
      });
    out({ type: "result", subtype: "success", is_error: false, result: "" });
  };
  if (asks(text, "hang")) return;
  if (asks(text, "fail"))
    return out({
      type: "result",
      subtype: "success",
      is_error: true,
      result: "limit reached",
    });
  if (!asks(text, "write")) return finish();
  const tool = {
    type: "tool_use",
    id: "t1",
    name: "Write",
    input: { file_path: "a.txt", content: "x" },
  };
  out({ type: "assistant", message: { id: "m0", content: [tool] } });
  waiting.set("p1", (answer) => {
    out({
      type: "user",
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: "t1",
            content: answer.behavior,
            is_error: answer.behavior === "deny",
          },
        ],
      },
    });
    finish();
  });
  out({
    type: "control_request",
    request_id: "p1",
    request: {
      subtype: "can_use_tool",
      tool_name: "Write",
      tool_use_id: "t1",
      input: tool.input,
      permission_suggestions: [
        { type: "setMode", mode: "acceptEdits", destination: "userSettings" },
      ],
    },
  });
}

/** Asks the app something and passes the answer on. */
function ask(method, params, then, extra) {
  const id = nextId++;
  waiting.set(id, then);
  out({ ...extra, id, method, params });
}

if (kind === "codex") {
  input.on("line", (line) => {
    const m = JSON.parse(line);
    if (!m.method) return waiting.get(m.id)?.(m.result);
    const ok = (result) => out({ id: m.id, result });
    const note = (method, params) =>
      out({ method, params: { threadId: "th", ...params } });
    switch (m.method) {
      case "initialize":
        return ok({ userAgent: "open_dram/1.2.3 (x)" });
      case "account/read":
        return ok({
          account: process.env.FAKE_SIGNED_OUT
            ? null
            : { type: "chatgpt", email: "b@example.test", planType: "plus" },
          requiresOpenaiAuth: true,
        });
      case "model/list":
        return ok({
          data: [
            {
              model: "big",
              displayName: "Big",
              isDefault: true,
              supportedReasoningEfforts: [{ reasoningEffort: "high" }],
            },
            { model: "old", displayName: "Old", hidden: true },
          ],
        });
      case "account/login/start":
        ok({ loginId: "l", authUrl: "https://auth.openai.com/x" });
        return setTimeout(
          () => note("account/login/completed", { success: true }),
          50,
        );
      case "thread/start":
        return ok({ thread: { id: "th" } });
      case "thread/resume":
        return out({ id: m.id, error: { code: -1, message: "no thread" } });
      case "turn/interrupt":
        ok({});
        return note("turn/completed", { turn: { status: "interrupted" } });
      case "turn/start": {
        ok({ turn: { id: "tu" } });
        const text = m.params.input[0].text;
        const answer = `a${Date.now()}`;
        const finish = () => {
          note("item/started", {
            item: { type: "agentMessage", id: answer, text: "" },
          });
          note("item/agentMessage/delta", {
            itemId: answer,
            delta: reply(text),
          });
          note("item/completed", {
            item: { type: "agentMessage", id: answer, text: reply(text) },
          });
          note("turn/completed", { turn: { status: "completed" } });
        };
        if (asks(text, "hang")) return;
        if (asks(text, "fail"))
          return note("turn/completed", {
            turn: { status: "failed", error: { message: "limit reached" } },
          });
        if (!asks(text, "write")) return finish();
        const item = {
          type: "commandExecution",
          id: "c1",
          command: "touch a",
          status: "inProgress",
        };
        note("item/started", { item });
        return ask(
          "item/commandExecution/requestApproval",
          { threadId: "th", itemId: "c1", command: "touch a" },
          (r) => {
            note("item/completed", {
              item: {
                ...item,
                status: r.decision === "decline" ? "declined" : "completed",
                aggregatedOutput: r.decision,
              },
            });
            finish();
          },
        );
      }
      default:
        if (m.id !== undefined) ok({});
    }
  });
}

if (kind === "acp") {
  let prompt = null;
  const extra = { jsonrpc: "2.0" };
  input.on("line", (line) => {
    const m = JSON.parse(line);
    if (!m.method) return waiting.get(m.id)?.(m.result);
    const ok = (result) => out({ ...extra, id: m.id, result });
    const update = (u) =>
      out({
        ...extra,
        method: "session/update",
        params: { sessionId: "se", update: u },
      });
    switch (m.method) {
      case "initialize":
        return ok({
          agentInfo: { version: "4.5.6" },
          authMethods: [],
          agentCapabilities: { loadSession: true },
        });
      case "session/new":
        if (process.env.FAKE_SIGNED_OUT)
          return out({
            ...extra,
            id: m.id,
            error: { code: -32000, message: "Authentication required" },
          });
        return ok({
          sessionId: "se",
          models: {
            currentModelId: "m1",
            availableModels: [{ modelId: "m1", name: "One" }],
          },
        });
      case "session/load":
        update({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "REPLAYED" },
        });
        return ok({});
      case "session/cancel":
        return out({
          ...extra,
          id: prompt,
          result: { stopReason: "cancelled" },
        });
      case "session/prompt": {
        prompt = m.id;
        const text = m.params.prompt[0].text;
        const finish = () => {
          update({
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: reply(text) },
          });
          ok({ stopReason: "end_turn" });
        };
        if (asks(text, "hang")) return;
        if (asks(text, "fail"))
          return out({
            ...extra,
            id: m.id,
            error: { code: -32603, message: "limit reached" },
          });
        if (!asks(text, "write")) return finish();
        const call = { toolCallId: "k1", title: "Edit a.txt", kind: "edit" };
        update({ sessionUpdate: "tool_call", ...call, status: "pending" });
        return ask(
          "session/request_permission",
          {
            sessionId: "se",
            toolCall: call,
            options: [
              { optionId: "yes", kind: "allow_once" },
              { optionId: "no", kind: "reject_once" },
            ],
          },
          (r) => {
            const allowed = r.outcome.optionId === "yes";
            update({
              sessionUpdate: "tool_call_update",
              toolCallId: "k1",
              status: allowed ? "completed" : "failed",
            });
            finish();
          },
          extra,
        );
      }
      default:
        if (m.id !== undefined) ok({});
    }
  });
}

if (kind === "pi") {
  if (argv.includes("--version")) {
    console.log("7.7.7");
    process.exit();
  }
  input.on("line", (line) => {
    const m = JSON.parse(line);
    const ok = (data) =>
      out({ type: "response", id: m.id, command: m.type, success: true, data });
    switch (m.type) {
      case "get_state":
        return ok({ model: { provider: "x", id: "one" } });
      case "get_available_models":
        return ok({
          models: process.env.FAKE_SIGNED_OUT
            ? []
            : [{ provider: "x", id: "one", name: "One", reasoning: true }],
        });
      case "abort":
        ok();
        return out({ type: "agent_settled" });
      case "prompt": {
        ok({});
        if (asks(m.message, "hang")) return;
        out({ type: "message_start" });
        const failed = asks(m.message, "fail");
        if (!failed)
          out({
            type: "message_update",
            // U+2028 is legal inside JSON and must not split the line.
            assistantMessageEvent: {
              type: "text_delta",
              contentIndex: 0,
              delta: `${reply(m.message)}\u2028`,
            },
          });
        out({
          type: "message_end",
          message: {
            role: "assistant",
            ...(failed
              ? { stopReason: "error", errorMessage: "limit reached" }
              : {}),
          },
        });
        return out({ type: "agent_settled" });
      }
      default:
        ok();
    }
  });
}

if (kind === "muse") {
  const extra = { jsonrpc: "2.0" };
  let finish = null;
  input.on("line", (line) => {
    const m = JSON.parse(line);
    const ok = (result) =>
      out({
        ...extra,
        id: m.id,
        result: { ...result, commandId: m.params?.commandId },
      });
    const note = (method, params) =>
      out({ ...extra, method, params: { sessionId: "ms", ...params } });
    const end = (terminal, error) =>
      note("turn/completed", { turnId: "mt", terminal, error });
    switch (m.method) {
      case "model/list":
        return ok({
          models: process.env.FAKE_SIGNED_OUT
            ? []
            : [{ modelId: "spark", displayLabel: "Spark", isDefault: true }],
        });
      case "session/start":
      case "session/resume":
        return ok({ session: { sessionId: "ms" } });
      case "turn/interrupt":
        ok({});
        return end("cancelled");
      case "approval/decide":
        ok({});
        return finish(m.params.choiceId);
      case "turn/start": {
        ok({ turnId: "mt" });
        const text = m.params.input[0].text;
        const answer = `i${Date.now()}`;
        const say = () => {
          note("item/started", {
            item: {
              itemId: answer,
              kind: "agentMessage",
              text: "",
              status: "inProgress",
            },
          });
          note("item/delta", { itemId: answer, delta: reply(text) });
          end("completed");
        };
        if (asks(text, "hang")) return;
        if (asks(text, "fail"))
          return end("failed", { message: "limit reached" });
        if (!asks(text, "write")) return say();
        const item = {
          itemId: "w1",
          kind: "toolCall",
          tool: "write",
          args: '{"path":"a.txt"}',
        };
        note("item/started", { item: { ...item, status: "inProgress" } });
        finish = (choice) => {
          note("item/completed", {
            item: {
              ...item,
              status: choice === "y" ? "completed" : "rejected",
            },
          });
          say();
        };
        return note("approval/requested", {
          approvalId: "ap",
          currentRequirementId: { approvalId: "ap", sourceIndex: 0 },
          toolName: "write",
          subject: { kind: "path", path: "a.txt" },
          availableChoices: [
            { choiceId: "y", decision: "approved" },
            { choiceId: "n", decision: "denied" },
          ],
        });
      }
      default:
        if (m.id !== undefined) ok({});
    }
  });
}
