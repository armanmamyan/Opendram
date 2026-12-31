import assert from "node:assert/strict";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { after } from "node:test";
import { ChatManager } from "../src/main/ai/chats.ts";
import { prepareShadowHome } from "../src/main/ai/drivers/codex.ts";
import { findSignInUrl } from "../src/main/ai/drivers/util.ts";
import {
  expandHome,
  findBinary,
  isAllowedEnvName,
  splitArgs,
  windowsShimLine,
} from "../src/main/ai/launch.ts";
import { handleAiOp } from "../src/main/ai/ops.ts";
import { ProviderManager } from "../src/main/ai/providers.ts";
import { ProviderStore } from "../src/main/ai/store.ts";
import { unsafeToolConfig } from "../src/main/ai/vault-guard.ts";
import {
  parseBlocks,
  parseInline,
} from "../src/renderer/src/screens/Chat/markdown.ts";
import { applyPatch } from "../src/renderer/src/screens/Chat/apply-patch.ts";
import {
  AI_DRIVERS,
  newProvider,
  nextInstanceId,
  ownHome,
} from "../src/shared/ai.ts";

const TOOL = path.join(import.meta.dirname, "fixtures", "fake-ai-tool.mjs");
const base = mkdtempSync(path.join(os.tmpdir(), "opendram-ai-"));
after(() => rmSync(base, { recursive: true, force: true }));
// The fake tool is a script with a shebang, which Windows cannot start.
const posix = { skip: process.platform === "win32" };

const flip = (b) => Buffer.from(b.map((x) => x ^ 0x5a));
const box = (available = true) => ({
  available: () => available,
  encrypt: (t) => flip(Buffer.from(t)),
  decrypt: (b) => String(flip(b)),
});
const code = (expected) => (err) => {
  assert.equal(err.code, expected);
  return true;
};

const PROTOCOL = {
  codex: "codex",
  claude: "claude",
  pi: "pi",
  muse: "muse",
};

/** Real managers around the fake tool. */
function setup(driver = "claude", env = {}, options = {}) {
  const root = mkdtempSync(path.join(base, "case-"));
  const vault = path.join(root, "vault");
  mkdirSync(vault);
  const log = path.join(root, "log");
  const store = new ProviderStore(root, box());
  for (const p of store.list()) store.remove(p.id);
  const values = { FAKE_AI: PROTOCOL[driver] ?? "acp", FAKE_LOG: log, ...env };
  store.save(
    {
      ...newProvider(driver, "p"),
      binaryPath: TOOL,
      env: Object.entries(values).map(([name, value]) => ({
        name,
        value,
        secret: name === "FAKE_KEY",
      })),
    },
    true,
  );
  const opened = [];
  const asked = [];
  let chats = null;
  const providers = new ProviderManager({
    store,
    scratch: path.join(root, "scratch"),
    appVersion: "0.0.0",
    openUrl: async (url) => void opened.push(url),
    confirmRun: async (c) => (asked.push(c), options.confirm ?? true),
    onChanged: () => {},
    onStale: (id) => chats?.providerChanged(id),
  });
  const patches = [];
  const place = { key: vault, folder: options.team ? null : vault };
  const make = () =>
    new ChatManager({
      providers,
      folder: path.join(root, "chats"),
      scratch: path.join(root, "empty"),
      place: async () => ({ ...place }),
      onPatch: (id, patch) => patches.push(patch),
      onTurnEnd: () => {},
    });
  chats = make();
  after(() => chats.closeAll());
  const send = (id, text, more) =>
    chats.send(id, text, {
      providerId: "p",
      model: null,
      effort: null,
      access: "ask",
      ...more,
    });
  const until = async (check) => {
    for (let i = 0; i < 500; i += 1) {
      const found = await check();
      if (found) return found;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("timed out");
  };
  const finished = (id) =>
    until(async () => {
      const chat = await chats.get(id);
      return chat.running ? null : chat;
    });
  const pending = (id) =>
    until(async () =>
      (await chats.get(id)).items.find((i) => i.status === "pending"),
    );
  return {
    root,
    vault,
    store,
    providers,
    opened,
    asked,
    patches,
    place,
    send,
    until,
    finished,
    pending,
    calls: () =>
      readFileSync(log, "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l)),
    get chats() {
      return chats;
    },
    restart: () => {
      chats.closeAll();
      chats = make();
      return chats;
    },
  };
}

test("launch arguments are split, never run", () => {
  assert.deepEqual(splitArgs(`--a "b c" 'd "e"' f\\g ""`), [
    "--a",
    "b c",
    'd "e"',
    "f\\g",
    "",
  ]);
  assert.deepEqual(splitArgs("$(id) `id` ; rm"), ["$(id)", "`id`", ";", "rm"]);
  assert.throws(() => splitArgs('--a "b'), code("BAD_LAUNCH_ARGS"));
  assert.equal(expandHome("~/x", "/h"), path.join("/h", "x"));
  assert.equal(expandHome("~other/x", "/h"), "~other/x");
});

test("a Windows shim line refuses what cmd.exe would reinterpret", () => {
  assert.equal(
    windowsShimLine("C:\\a b\\x.cmd", ["--m", "a&b"]),
    '""C:\\a b\\x.cmd" "--m" "a&b""',
  );
  for (const bad of ['a"&calc', "%PATH%", "a\nb", "!x!"])
    assert.throws(
      () => windowsShimLine("x.cmd", [bad]),
      code("BAD_LAUNCH_ARGS"),
    );
});

test("variables that load code into a tool are refused", () => {
  for (const name of ["OPENAI_API_KEY", "HTTPS_PROXY", "ANTHROPIC_BASE_URL"])
    assert.equal(isAllowedEnvName(name), true, name);
  for (const name of [
    "NODE_OPTIONS",
    "LD_PRELOAD",
    "DYLD_INSERT_LIBRARIES",
    "PATH",
    "Path",
    "ELECTRON_RUN_AS_NODE",
    "BASH_ENV",
    "A=B",
    "1A",
    "",
  ])
    assert.equal(isAllowedEnvName(name), false, name);
});

test(
  "programs are found by name on the PATH or by absolute path",
  posix,
  () => {
    const dir = path.dirname(TOOL);
    assert.equal(findBinary("fake-ai-tool.mjs", `/nope:${dir}`), TOOL);
    assert.equal(findBinary(TOOL, ""), TOOL);
    assert.equal(findBinary("./fake-ai-tool.mjs", dir), null);
    assert.equal(findBinary("absent", dir), null);
    assert.equal(findBinary(import.meta.filename, ""), null, "not executable");
  },
);

test("only links on the tool's own sign-in hosts are opened", () => {
  const hosts = /(^|\.)claude\.ai$/;
  const find = (t) => findSignInUrl(t, hosts);
  assert.equal(
    find("go \u001b[4mhttps://claude.ai/o?a=1\u001b[0m."),
    "https://claude.ai/o?a=1",
  );
  assert.equal(find("https://claude.ai.evil.test/ http://claude.ai/"), null);
  assert.equal(find("https://claude.ai@evil.test/"), null);
});

test("instance ids count up per tool", () => {
  assert.equal(nextInstanceId("codex", []), "codex");
  assert.equal(nextInstanceId("codex", ["codex", "Codex_2"]), "codex_3");
  assert.equal(new Set(AI_DRIVERS.map((d) => d.id)).size, AI_DRIVERS.length);
});

test("secret variables are encrypted and never handed back", () => {
  const dir = mkdtempSync(path.join(base, "store-"));
  const store = new ProviderStore(dir, box());
  assert.deepEqual(
    store.list().map((p) => p.id),
    ["codex", "claude", "cursor"],
  );
  const config = {
    ...newProvider("claude", "c2"),
    env: [
      { name: "ANTHROPIC_API_KEY", value: "sk-hidden", secret: true },
      { name: "BASE", value: "plain", secret: false },
    ],
  };
  const saved = store.save(config, true);
  assert.equal(saved.env[0].value, null);
  for (const f of readdirSync(dir))
    assert.ok(
      !readFileSync(path.join(dir, f), "utf8").includes("sk-hidden"),
      f,
    );
  // Saving the masked view keeps the value, also after a restart.
  store.save({ ...saved, label: "Two" }, false);
  const again = new ProviderStore(dir, box());
  assert.equal(again.env("c2").ANTHROPIC_API_KEY, "sk-hidden");
  assert.equal(again.env("c2").BASE, "plain");
  // Unmasking does not reveal it.
  const open = again.save(
    { ...saved, env: [{ ...saved.env[0], secret: false }] },
    false,
  );
  assert.equal(open.env[0].value, "");
  again.remove("c2");
  assert.deepEqual(again.env("c2"), {});
});

test("bad provider settings are refused", () => {
  const dir = mkdtempSync(path.join(base, "store-"));
  const store = new ProviderStore(dir, box(false));
  const make = (patch) => () =>
    store.save({ ...newProvider("codex", "x"), ...patch }, true);
  assert.throws(make({ id: "../x" }), code("BAD_INSTANCE_ID"));
  assert.throws(make({ id: "CODEX" }), code("INSTANCE_ID_TAKEN"));
  assert.throws(make({ driver: "nope" }), code("BAD_PROVIDER"));
  assert.throws(make({ binaryPath: "a\nb" }), code("BAD_PROVIDER"));
  const env = (name) => ({ env: [{ name, value: "v", secret: true }] });
  assert.throws(make(env("NODE_OPTIONS")), code("BAD_ENV_NAME"));
  assert.throws(make(env("KEY")), code("NO_KEYCHAIN"));
  assert.equal(existsSync(path.join(dir, "ai-secrets.bin")), false);
});

test("a shadow home links everything but the sign-in", posix, () => {
  const home = mkdtempSync(path.join(base, "home-"));
  writeFileSync(path.join(home, "auth.json"), "{}");
  writeFileSync(path.join(home, "config.toml"), "");
  mkdirSync(path.join(home, "sessions"));
  const shadow = path.join(base, "shadow", "personal");
  prepareShadowHome(shadow, home);
  prepareShadowHome(shadow, home);
  assert.deepEqual(readdirSync(shadow).sort(), ["config.toml", "sessions"]);
  assert.ok(lstatSync(path.join(shadow, "config.toml")).isSymbolicLink());
  assert.throws(() => prepareShadowHome(home, home), code("SHADOW_HOME_SAME"));
});

test("a program or home change needs the user's yes", posix, async () => {
  const no = setup("claude", {}, { confirm: false });
  const current = no.store.get("p");
  await assert.rejects(
    no.providers.save({ ...current, binaryPath: "/bin/sh" }, false),
    code("NOT_CONFIRMED"),
  );
  assert.equal(no.store.get("p").binaryPath, TOOL);
  no.asked.length = 0;
  await no.providers.save({ ...current, label: "New name" }, false);
  assert.equal(no.asked.length, 0);
});

test("a second account gets its own folder without a question", async () => {
  assert.deepEqual(ownHome("codex", "codex_2"), {
    homePath: "",
    shadowHomePath: "~/.codex-opendram/codex_2",
  });
  assert.equal(ownHome("cursor", "cursor_2").homePath, "");
  const s = setup("claude", {}, { confirm: false });
  const second = {
    ...newProvider("claude", "claude_2"),
    ...ownHome("claude", "claude_2"),
    enabled: false,
  };
  await s.providers.save(second, true);
  assert.equal(s.asked.length, 0);
  await assert.rejects(
    s.providers.save({ ...second, homePath: "~/elsewhere" }, false),
    code("NOT_CONFIRMED"),
  );
});

test("answers parse into plain blocks", () => {
  const blocks = parseBlocks(
    "# Title\n\nHi\nthere\n\n1. one\n   more\n2. two\n\n| a | b |\n|---|---|\n| 1 | x\\|y |\n\n> quote\n\n---\n```js\nlet a = 1;\n",
  );
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["heading", "paragraph", "list", "table", "quote", "rule", "code"],
  );
  assert.deepEqual(blocks[2].items, [
    { depth: 0, text: "one\nmore" },
    { depth: 0, text: "two" },
  ]);
  assert.deepEqual(blocks[3].rows, [["1", "x|y"]]);
  // Still streaming: an open fence is already code.
  assert.equal(blocks[6].text, "let a = 1;\n");
});

test("only web links in answers become links", () => {
  assert.deepEqual(parseInline("a **b** `c*d*` snake_case_name 2 * 3 * 4"), [
    { type: "text", text: "a " },
    { type: "strong", text: "b" },
    { type: "text", text: " " },
    { type: "code", text: "c*d*" },
    { type: "text", text: " snake_case_name 2 * 3 * 4" },
  ]);
  assert.equal(parseInline("[x](javascript:alert(1))")[0].type, "text");
  assert.equal(parseInline("see https://a.am/x.")[1].url, "https://a.am/x");
});

test("hostile answers parse quickly", () => {
  const started = Date.now();
  for (const bit of ["**a", "`a", "``a`", "*a ", "_a ", "[a](", "| a "])
    parseInline(bit.repeat(4000));
  parseBlocks("- a\n\n".repeat(20000));
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`);
});

test("a chat follows the changes main sends", () => {
  const chat = { id: "c", title: "", items: [] };
  const item = { id: "1", type: "assistant", text: "Hel", at: "" };
  let next = applyPatch(chat, { type: "item", item });
  next = applyPatch(next, { type: "delta", itemId: "1", text: "lo" });
  assert.equal(next.items[0].text, "Hello");
  next = applyPatch(next, { type: "item", item: { ...item, text: "Bye" } });
  assert.deepEqual(
    next.items.map((i) => i.text),
    ["Bye"],
  );
});

for (const driver of ["codex", "claude", "grok", "opencode", "pi", "muse"]) {
  test(`${driver}: checks the account and lists models`, posix, async () => {
    const s = setup(driver);
    const [p] = await s.providers.refresh();
    assert.equal(p.status.state, "ready", p.status.detail);
    if (driver !== "muse") assert.match(p.status.version, /^\d+\.\d+\.\d+$/);
    assert.ok(p.status.models.length > 0);
    assert.equal(
      p.status.models.some((m) => m.id === "old"),
      false,
    );
    const out = setup(driver, { FAKE_SIGNED_OUT: "1" });
    assert.equal((await out.providers.refresh())[0].status.state, "signedOut");
  });

  test(
    `${driver}: streams an answer and continues the chat`,
    posix,
    async () => {
      const s = setup(driver);
      const { id } = await s.send(null, "hi");
      const chat = await s.finished(id);
      assert.deepEqual(
        chat.items.map((i) => i.type),
        ["user", "assistant"],
      );
      assert.match(chat.items[1].text, /^Hello there/);
      // What the page assembles from patches equals what is stored.
      const page = new Map();
      for (const p of s.patches) {
        if (p.type === "item") page.set(p.item.id, { ...p.item });
        if (p.type === "delta") page.get(p.itemId).text += p.text;
      }
      assert.deepEqual([...page.values()], chat.items);
      s.restart();
      await s.send(id, "again");
      const later = await s.finished(id);
      assert.deepEqual(
        later.items.map((i) => i.type),
        ["user", "assistant", "user", "assistant"],
      );
      assert.equal(JSON.stringify(later).includes("REPLAYED"), false);
    },
  );

  test(
    `${driver}: reports a failed turn in the tool's words`,
    posix,
    async () => {
      const s = setup(driver);
      const { id } = await s.send(null, "fail");
      const last = (await s.finished(id)).items.at(-1);
      assert.equal(last.type, "error");
      assert.equal(last.code, "TURN_FAILED");
      assert.equal(last.text, "limit reached");
    },
  );

  test(`${driver}: stops`, posix, async () => {
    const s = setup(driver);
    const { id } = await s.send(null, "hang");
    await assert.rejects(s.send(id, "more"), code("CHAT_BUSY"));
    await new Promise((r) => setTimeout(r, 300));
    await s.chats.stop(id);
    const chat = await s.finished(id);
    assert.equal(
      chat.items.some((i) => i.type === "error"),
      false,
    );
  });
}

for (const driver of ["codex", "claude", "grok", "muse"]) {
  test(
    `${driver}: asks before a change and passes the answer on`,
    posix,
    async () => {
      const s = setup(driver);
      const { id } = await s.send(null, "write");
      const first = await s.pending(id);
      assert.ok(first.detail || first.title);
      await s.chats.decide(id, first.id, "once");
      let chat = await s.finished(id);
      const tool = () => chat.items.findLast((i) => i.type === "tool");
      assert.equal(tool().status, "done");
      assert.equal(chat.items.find((i) => i.id === first.id).status, "allowed");
      await assert.rejects(
        s.chats.decide(id, first.id, "once"),
        code("APPROVAL_GONE"),
      );

      const other = await s.send(null, "write");
      const second = await s.pending(other.id);
      // Anything but a clear yes counts as no.
      await s.chats.decide(other.id, second.id, "whatever");
      chat = await s.finished(other.id);
      assert.equal(tool().status, "declined");
    },
  );

  test(
    `${driver}: read access never asks and never allows`,
    posix,
    async () => {
      const s = setup(driver);
      const { id } = await s.send(null, "write", { access: "read" });
      const chat = await s.finished(id);
      assert.equal(
        chat.items.some((i) => i.type === "approval"),
        false,
      );
      assert.equal(
        chat.items.find((i) => i.type === "tool").status,
        "declined",
      );
    },
  );
}

test(
  "Pi cannot ask, so it only gets reading tools unless edits are on",
  posix,
  async () => {
    for (const [access, limited] of [
      ["ask", true],
      ["edit", false],
    ]) {
      const s = setup("pi");
      const { id } = await s.send(null, "hi", { access });
      await s.finished(id);
      assert.equal(s.calls().at(-1).includes("--tools"), limited, access);
      assert.ok(s.calls().at(-1).includes("--no-approve"));
    }
  },
);

test(
  "Claude ignores settings and servers found in the vault",
  posix,
  async () => {
    const s = setup("claude");
    await s.finished((await s.send(null, "hi", { model: "opus" })).id);
    const args = s.calls().at(-1);
    assert.equal(args[args.indexOf("--setting-sources") + 1], "user");
    assert.ok(args.includes("--strict-mcp-config"));
    assert.equal(args[args.indexOf("--model") + 1], "opus");
  },
);

test(
  "option-like model names never reach the command line",
  posix,
  async () => {
    const s = setup("claude");
    await s.finished(
      (await s.send(null, "hi", { model: "--dangerously-skip-permissions" }))
        .id,
    );
    assert.equal(
      s.calls().flat().includes("--dangerously-skip-permissions"),
      false,
    );
  },
);

test(
  "a lost session starts again with the earlier messages",
  posix,
  async () => {
    const s = setup("claude", { FAKE_LOST: "1" });
    const { id } = await s.send(null, "first words");
    await s.finished(id);
    s.restart();
    await s.send(id, "prompt");
    const text = (await s.finished(id)).items.at(-1).text;
    assert.match(text, /<earlier_conversation>\nUser: first words/);
    assert.match(text, /Assistant: Hello there/);
  },
);

test(
  "tools without a system prompt get the vault rules first",
  posix,
  async () => {
    const s = setup("grok");
    const { id } = await s.send(null, "prompt");
    assert.match((await s.finished(id)).items.at(-1).text, /Read AGENTS\.md/);
    const team = setup("grok", {}, { team: true });
    const other = await team.send(null, "prompt");
    const text = (await team.finished(other.id)).items.at(-1).text;
    assert.match(text, /not on this\s+computer/);
  },
);

test("team workspace chats are never written to disk", posix, async () => {
  const s = setup("claude", {}, { team: true });
  const { id } = await s.send(null, "hi");
  await s.finished(id);
  assert.equal((await s.chats.list()).chats.length, 1);
  assert.equal((await s.chats.list()).hasFolder, false);
  assert.equal(existsSync(path.join(s.root, "chats")), false);
});

test("chats belong to their vault", posix, async () => {
  const s = setup("claude");
  const { id } = await s.send(null, "hi");
  await s.finished(id);
  s.place.key = "/another";
  assert.deepEqual((await s.chats.list()).chats, []);
  assert.equal(await s.chats.get(id), null);
  await assert.rejects(s.chats.remove(id), code("NO_CHAT"));
  s.place.key = s.vault;
  assert.equal(await s.chats.get("../../ai-providers"), null);
  await s.chats.rename(id, "  New\nname ");
  s.restart();
  assert.equal((await s.chats.list()).chats[0].title, "New name");
  await s.chats.remove(id);
  assert.deepEqual((await s.chats.list()).chats, []);
});

test("closing the vault ends open questions", posix, async () => {
  const s = setup("claude");
  const { id } = await s.send(null, "write");
  await s.pending(id);
  s.restart();
  const chat = await s.chats.get(id);
  assert.equal(chat.running, false);
  assert.equal(
    chat.items.some((i) => /pending|running/.test(i.status)),
    false,
  );
});

test("a vault that brings its own tool setup is refused", posix, async () => {
  const s = setup("cursor");
  writeFileSync(path.join(s.vault, ".mcp.json"), "{}");
  const { id } = await s.send(null, "hi");
  const last = (await s.finished(id)).items.at(-1);
  assert.equal(last.code, "VAULT_HAS_TOOL_CONFIG");
  assert.equal(last.text, ".mcp.json");
  assert.equal(unsafeToolConfig("claude", s.vault), null);
});

test("a provider that is off or missing cannot chat", posix, async () => {
  const s = setup("claude");
  await s.providers.save({ ...s.store.get("p"), enabled: false }, false);
  await assert.rejects(s.send(null, "hi"), code("PROVIDER_OFF"));
  await assert.rejects(
    s.send(null, "hi", { providerId: "x" }),
    code("NO_PROVIDER"),
  );
  await s.providers.save(
    { ...s.store.get("p"), enabled: true, binaryPath: "/nope/claude" },
    false,
  );
  await assert.rejects(s.send(null, "hi"), code("NOT_INSTALLED"));
  assert.equal((await s.providers.refresh())[0].status.state, "missing");
});

test(
  "sign-in opens the page, takes the code and checks again",
  posix,
  async () => {
    const s = setup("claude");
    await s.providers.startSignIn("p");
    await s.until(() => s.opened.length);
    assert.deepEqual(s.opened, ["https://claude.ai/oauth?x=1"]);
    const [p] = s.providers.list();
    assert.equal(p.signIn.needsCode, true);
    assert.throws(
      () => s.providers.submitCode("p", "a b\nc"),
      code("BAD_CODE"),
    );
    s.providers.submitCode("p", " good-code ");
    await s.until(() => {
      const [now] = s.providers.list();
      return !now.signIn && now.status.state === "ready";
    });
    // A wrong code ends in a reason, not in silence.
    await s.providers.startSignIn("p");
    await s.until(() => s.opened.length === 2);
    s.providers.submitCode("p", "bad-code");
    await s.until(() => s.providers.list()[0].status.state === "signedOut");
  },
);

test(
  "sign-in through the browser finishes by itself; cancel is quiet",
  posix,
  async () => {
    const s = setup("codex");
    await s.providers.startSignIn("p");
    await s.until(() => s.opened.length && !s.providers.list()[0].signIn);
    await s.providers.startSignIn("p");
    assert.equal(s.providers.cancelSignIn("p")[0].signIn, null);
    await assert.rejects(
      setup("pi").providers.startSignIn("p"),
      code("TERMINAL_SIGN_IN"),
    );
  },
);

test(
  "an API key is stored as a secret and reaches the tool",
  posix,
  async () => {
    const s = setup("claude", { FAKE_KEY: "from-keychain" });
    const { id } = await s.send(null, "env");
    assert.equal((await s.finished(id)).items.at(-1).text, "from-keychain");
    const [p] = await s.providers.useApiKey("p", "sk-ant-test-key");
    const saved = p.env.find((v) => v.name === "ANTHROPIC_API_KEY");
    assert.deepEqual(saved, {
      name: "ANTHROPIC_API_KEY",
      value: null,
      secret: true,
    });
    const [out] = await s.providers.signOut("p");
    assert.equal(
      out.env.some((v) => v.name === "ANTHROPIC_API_KEY"),
      false,
    );
    await assert.rejects(
      s.providers.useApiKey("p", "a b"),
      code("BAD_API_KEY"),
    );
  },
);

test("ops survive payloads of any shape", posix, async () => {
  const s = setup("claude");
  const host = {
    providers: s.providers,
    chats: s.chats,
    openUrl: async () => {},
  };
  for (const payload of [undefined, null, 5, "x", [], {}]) {
    await assert.rejects(
      handleAiOp("ai.chats.send", payload, host),
      (e) => !!e.code,
    );
    await assert.rejects(
      handleAiOp("ai.providers.save", payload, host),
      code("BAD_PROVIDER"),
    );
    assert.equal(await handleAiOp("ai.chats.get", payload, host), null);
    await assert.rejects(
      handleAiOp("ai.nope", payload, host),
      code("UNKNOWN_AI_OP"),
    );
  }
});
