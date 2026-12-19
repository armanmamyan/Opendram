import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, mock, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "open-dram-hardening-"));
after(() => rmSync(dir, { recursive: true, force: true }));
// electron-vite provides these to the bundled main process.
globalThis.__dirname = dir;
process.resourcesPath = dir;

let handler;
const opened = [];
const revealed = [];
let forks = 0;
class FakeChild extends EventEmitter {
  postMessage() {}
  kill() {}
}
mock.module("electron", {
  namedExports: {
    app: {
      isPackaged: true,
      getPath: () => dir,
      getVersion: () => "0.0.0",
      setAsDefaultProtocolClient() {},
    },
    BrowserWindow: class {},
    Menu: {
      buildFromTemplate: () => ({ popup() {} }),
      setApplicationMenu() {},
    },
    nativeTheme: {},
    dialog: {},
    ipcMain: { handle: (_channel, fn) => (handler = fn) },
    shell: {
      openPath: async (p) => {
        opened.push(p);
        return "";
      },
      showItemInFolder: (p) => revealed.push(p),
      openExternal: async () => {},
    },
    safeStorage: { isEncryptionAvailable: () => false },
    utilityProcess: {
      fork: () => {
        forks++;
        const child = new FakeChild();
        // The worker dies before it ever reports "ready".
        setImmediate(() => child.emit("exit", 1));
        return child;
      },
    },
  },
});

const APP_URL = "file:///App/out/renderer/index.html";
mock.module("../src/main/config.ts", {
  namedExports: {
    REMOTE_NOT_CONFIGURED: "not configured",
    config: { remoteReady: false, webOrigin: "https://example.test" },
  },
});
mock.module("../src/main/window.ts", {
  namedExports: { isAppContentsUrl: (url) => url === APP_URL },
});

const { localVaultPath, isAppUrl, isInside, isLaunchable, isLoopbackUrl } =
  await import("../src/main/guards.ts");
const { parseDeepLink } = await import("../src/main/protocol.ts");
const { registerIpc } = await import("../src/main/ipc.ts");
const { EngineHost } = await import("../src/main/engine-host.ts");

test("only addresses on this computer count as a local API", () => {
  for (const url of [
    "http://localhost:3000",
    "http://api.localhost:3000/v1",
    "http://127.0.0.1:3000",
    "http://[::1]:3000",
  ])
    assert.equal(isLoopbackUrl(url), true, url);
  for (const url of [
    "https://api.example.test",
    "https://localhost.example.test",
    "http://127.0.0.1.example.test",
    "localhost:3000",
    "",
  ])
    assert.equal(isLoopbackUrl(url), false, url);
});

test("open links only accept plain local absolute paths", () => {
  assert.equal(localVaultPath("/Users/me/vault", "darwin"), "/Users/me/vault");
  assert.equal(localVaultPath("C:\\Vaults\\Main", "win32"), "C:\\Vaults\\Main");
  for (const [p, platform] of [
    ["\\\\attacker\\share", "win32"],
    ["//attacker/share", "win32"],
    ["//attacker/share", "darwin"],
    ["\\\\?\\C:\\vault", "win32"],
    ["relative/vault", "darwin"],
    ["vault", "win32"],
    ["", "darwin"],
    ["/vault\0x", "darwin"],
  ])
    assert.equal(localVaultPath(p, platform), null, p);
  assert.equal(
    parseDeepLink("opendram://open?path=%5C%5Cattacker%5Cshare"),
    null,
  );
});

test("sign-in links open the workspace flow only when they are well formed", () => {
  const link =
    "opendram://workspace/sign-in#project=abcdefghijklmnopqrst&key=sb_publishable_abcdefgh12345678";
  assert.deepEqual(parseDeepLink(link), { kind: "workspace", url: link });
  assert.equal(
    parseDeepLink(link.replace("abcdefghijklmnopqrst", "evil.example")),
    null,
  );
});

test("password reset links open the workspace flow only at their own path", () => {
  for (const link of [
    "opendram://workspace/reset#access_token=a.b.c&refresh_token=abcdefgh1234&type=recovery",
    // An expired link still opens the app, which explains what to do.
    "opendram://workspace/reset#error=access_denied&error_code=otp_expired",
  ])
    assert.deepEqual(parseDeepLink(link), { kind: "workspace", url: link });
  for (const link of [
    "opendram://workspace/reset",
    "opendram://workspace/reset#refresh_token=abcdefgh1234&type=magiclink",
    "opendram://workspace/other#refresh_token=abcdefgh1234&type=recovery",
  ])
    assert.equal(parseDeepLink(link), null);
});

test("only the app's own page counts as app content", () => {
  const prod = { devOrigin: null, indexFile: "/App/out/renderer/index.html" };
  assert.equal(isAppUrl("file:///App/out/renderer/index.html", prod), true);
  assert.equal(isAppUrl("file:///App/out/renderer/index.html#/x", prod), true);
  assert.equal(isAppUrl("file:///tmp/evil.html", prod), false);
  assert.equal(isAppUrl("http://localhost:5173/", prod), false);
  const dev = { devOrigin: "http://localhost:5173", indexFile: "" };
  assert.equal(isAppUrl("http://localhost:5173/settings", dev), true);
  assert.equal(isAppUrl("http://localhost.evil.com/", dev), false);
  assert.equal(isAppUrl("http://localhost:3000/", dev), false);
});

test("path containment and launchable file types", () => {
  assert.equal(isInside("/v", "/v/exports/a.pdf", "darwin"), true);
  assert.equal(isInside("/v", "/v", "darwin"), true);
  assert.equal(isInside("/v", "/v/..foo", "darwin"), true);
  assert.equal(isInside("/v", "/v/../etc/passwd", "darwin"), false);
  assert.equal(isInside("/v", "/vault2/x", "darwin"), false);
  assert.equal(isInside("C:\\v", "C:\\v\\a.pdf", "win32"), true);
  assert.equal(isInside("C:\\v", "D:\\v\\a.pdf", "win32"), false);
  for (const f of ["a.exe", "Calc.app", "x.command", "y.LNK", "z.ps1"])
    assert.equal(isLaunchable(f), true, f);
  for (const f of ["a.pdf", "b.xlsx", "c.md", "exports"])
    assert.equal(isLaunchable(f), false, f);
});

test("open and reveal are limited to the open vault; programs are only revealed", async () => {
  const vault = path.join(dir, "vault");
  const outside = path.join(dir, "outside");
  mkdirSync(path.join(vault, "exports"), { recursive: true });
  mkdirSync(outside);
  writeFileSync(path.join(vault, "exports", "report.pdf"), "pdf");
  writeFileSync(path.join(vault, "evil.exe"), "x");
  writeFileSync(path.join(outside, "secret.txt"), "x");
  symlinkSync(outside, path.join(vault, "link"));

  const engine = {
    invoke: async (op) =>
      op === "vault.stat"
        ? { ok: true, data: { path: vault } }
        : { ok: false, code: "INTERNAL" },
  };
  const contents = { id: 7 };
  const win = {
    isDestroyed: () => false,
    webContents: contents,
  };
  const telemetry = { recordOp() {}, milestone() {}, vaultOpened() {} };
  registerIpc({
    engine,
    auth: {},
    updater: {},
    telemetry,
    mainWindow: () => win,
  });
  const frame = { parent: null, url: APP_URL };
  const call = (op, payload, from = frame) =>
    handler({ sender: { id: 7 }, senderFrame: from }, op, payload);
  const report = path.join(vault, "exports", "report.pdf");

  for (const from of [
    { parent: null, url: "http://localhost.evil.com/" },
    { parent: {}, url: APP_URL },
    null,
  ]) {
    const res = await call("host.openPath", { path: report }, from);
    assert.equal(res.ok, false);
  }
  assert.equal(opened.length, 0);

  assert.deepEqual(await call("host.openPath", { path: report }), {
    ok: true,
    data: { ok: true },
  });
  for (const p of [
    path.join(outside, "secret.txt"),
    path.join(vault, "link", "secret.txt"),
    "/etc/hosts",
    "../outside/secret.txt",
  ]) {
    const res = await call("host.openPath", { path: p });
    assert.equal(res.data.ok, false, p);
  }
  const exe = await call("host.openPath", {
    path: path.join(vault, "evil.exe"),
  });
  assert.equal(exe.data.ok, false);
  assert.equal(opened.length, 1);
  assert.ok(revealed.some((p) => p.endsWith("evil.exe")));
  assert.equal(
    (await call("host.reveal", { path: "/etc/hosts" })).data.ok,
    false,
  );
  assert.equal((await call("host.reveal", { path: vault })).data.ok, true);
});

test("calls fail instead of hanging when the engine never becomes ready", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    const host = new EngineHost();
    const pending = host.invoke("vault.stat", undefined);
    // Let each fake worker exit, then fire the restart back-off timers.
    for (let i = 0; i < 8; i++) {
      await new Promise((resolve) => setImmediate(resolve));
      mock.timers.tick(2_000);
    }
    const res = await pending;
    assert.equal(res.ok, false);
    assert.equal(res.messageEn, "The engine is not running.");
    assert.equal(forks, 4);
    await host.stop();
  } finally {
    mock.timers.reset();
  }
});
