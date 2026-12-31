import type { AiToolKind } from "../../../shared/ai.ts";
import { AiError, plainText } from "../errors.ts";
import { ToolProcess } from "../launch.ts";
import type { DriverContext, SignInFlow, SignInHooks } from "./types.ts";

export type Json = Record<string, unknown>;

export const obj = (v: unknown): Json =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {};
export const arr = (v: unknown): Json[] =>
  Array.isArray(v) ? v.map((x) => obj(x)) : [];
export const str = (v: unknown): string => (typeof v === "string" ? v : "");
export const strOrNull = (v: unknown): string | null => str(v) || null;

/** Tool output kept per item; the rest stays in the tool's own log. */
const MAX_OUTPUT = 20_000;
export function clip(text: string, max = MAX_OUTPUT): string {
  return text.length > max ? `${text.slice(0, max)}\n…` : text;
}

/** One line describing what a tool call acts on. */
export function describeInput(input: Json): string {
  for (const key of [
    "command",
    "file_path",
    "filePath",
    "path",
    "notebook_path",
    "pattern",
    "query",
    "url",
    "description",
  ]) {
    const value = input[key];
    if (typeof value === "string" && value) return value;
    if (Array.isArray(value) && value.every((v) => typeof v === "string"))
      return value.join(" ");
  }
  const text = JSON.stringify(input);
  return text === "{}" ? "" : clip(text, 2000);
}

export function toolKind(name: string): AiToolKind {
  const n = name.toLowerCase();
  if (/bash|shell|exec|command|terminal/.test(n)) return "command";
  if (/edit|write|patch|delete|move|create/.test(n)) return "edit";
  if (/grep|glob|search|find|fetch|^ls$/.test(n)) return "search";
  if (/read|view|open/.test(n)) return "read";
  return "other";
}

const HTTPS_TOKEN = /https:\/\/[^\s"'<>]+/g;

/** First https link on one of the tool's own sign-in hosts. */
export function findSignInUrl(text: string, hosts: RegExp): string | null {
  for (const [token] of plainText(text, 40_000).matchAll(HTTPS_TOKEN)) {
    const candidate = token.replace(/[.,;:!?)>\]]+$/, "");
    try {
      const url = new URL(candidate);
      if (!url.username && !url.password && hosts.test(url.hostname))
        return candidate;
    } catch {
      // Not a link after all.
    }
  }
  return null;
}

/** Drives `<tool> login`: finds its link, passes a code on, waits for exit. */
export function cliSignIn(
  ctx: DriverContext,
  hooks: SignInHooks,
  options: {
    args: string[];
    hosts: RegExp;
    needsCode: boolean;
    opensBrowser: boolean;
    env?: Record<string, string>;
  },
): SignInFlow {
  let seen = "";
  let reported = false;
  let cancelled = false;
  const watch = (text: string) => {
    seen = (seen + text).slice(-40_000);
    if (reported) return;
    // A link still being written has no whitespace after it yet.
    const complete = seen.slice(0, seen.search(/\s\S*$/) + 1);
    const url = findSignInUrl(complete, options.hosts);
    if (!url) return;
    reported = true;
    hooks.onUrl(url, {
      needsCode: options.needsCode,
      opened: options.opensBrowser,
    });
  };
  const tool = new ToolProcess(
    { ...ctx.target, env: { ...ctx.target.env, ...options.env } },
    options.args,
    ctx.scratch,
    (line) => watch(`${line}\n`),
    watch,
  );
  return {
    done: tool.done.then((code) => {
      if (cancelled) throw new AiError("SIGN_IN_CANCELLED");
      if (code !== 0) throw new AiError("SIGN_IN_FAILED", plainText(seen, 400));
    }),
    submitCode: (code) => tool.write(`${code}\n`),
    cancel: () => {
      cancelled = true;
      tool.kill();
    },
  };
}
