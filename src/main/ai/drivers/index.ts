import type { AiDriverId } from "../../../shared/ai.ts";
import { acpDriver } from "./acp.ts";
import { claude } from "./claude.ts";
import { codex } from "./codex.ts";
import { muse } from "./muse.ts";
import { pi } from "./pi.ts";
import type { Driver } from "./types.ts";
import { cliSignIn } from "./util.ts";

const cursor = acpDriver({
  args: ["acp"],
  quietAuth: ["cursor_login"],
  status: { args: ["status"], signedOut: /not (logged|signed) in/i },
  signIn: (ctx, hooks) =>
    cliSignIn(ctx, hooks, {
      args: ["login"],
      hosts: /(^|\.)cursor\.(com|sh)$/,
      needsCode: false,
      opensBrowser: false,
      env: { NO_OPEN_BROWSER: "1" },
    }),
  signOutArgs: ["logout"],
});

const grok = acpDriver({
  // Without --no-leader a process started earlier, with another account's
  // environment, could answer instead.
  args: ["agent", "--no-leader"],
  tail: ["stdio"],
  quietAuth: ["cached_token", "xai.api_key"],
  signIn: (ctx, hooks) =>
    cliSignIn(ctx, hooks, {
      args: ["login", "--oauth"],
      hosts: /(^|\.)(x\.ai|grok\.com|x\.com)$/,
      needsCode: false,
      opensBrowser: true,
    }),
  signOutArgs: ["logout"],
});

const opencode = acpDriver({
  args: ["acp"],
  quietAuth: [],
  signIn: null,
  signOutArgs: null,
  env: {
    // OpenCode edits without asking by default, and would load a config
    // (plugins included) found in the vault.
    OPENCODE_CONFIG_CONTENT: JSON.stringify({
      permission: { edit: "ask", bash: "ask" },
    }),
    OPENCODE_DISABLE_PROJECT_CONFIG: "1",
  },
});

const antigravity = acpDriver({
  args: ["acp"],
  quietAuth: [],
  signIn: (ctx, hooks) =>
    cliSignIn(ctx, hooks, {
      args: ["acp", "--login"],
      hosts: /(^|\.)(google\.com|antigravity\.google)$/,
      needsCode: true,
      opensBrowser: false,
      env: { BROWSER: "true" },
    }),
  signOutArgs: null,
});

export const drivers: Record<AiDriverId, Driver> = {
  codex,
  claude,
  cursor,
  grok,
  opencode,
  antigravity,
  muse,
  pi,
};
