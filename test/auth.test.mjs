import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, beforeEach, mock, test } from "node:test";

const userData = mkdtempSync(path.join(tmpdir(), "open-dram-auth-test-"));
let authWindow;
class FakeWindow extends EventEmitter {
  constructor() {
    super();
    authWindow = this;
    this.webContents = new EventEmitter();
    this.webContents.setWindowOpenHandler = () => {};
  }
  loadURL(url) {
    this.url = url;
    return Promise.resolve();
  }
  focus() {}
  isDestroyed() {
    return false;
  }
  close() {
    this.emit("closed");
  }
}
const electronApp = { isPackaged: true, getPath: () => userData };
let encryption = true;
const clearedPartitions = [];
mock.module("electron", {
  namedExports: {
    app: electronApp,
    BrowserWindow: FakeWindow,
    shell: { openExternal() {} },
    session: {
      fromPartition: (name) => ({
        clearStorageData: async () => clearedPartitions.push(name),
      }),
    },
    safeStorage: {
      isEncryptionAvailable: () => encryption,
      encryptString: (s) => Buffer.from(`enc:${s}`, "utf8"),
      decryptString: (b) => b.toString("utf8").replace(/^enc:/, ""),
    },
  },
});
mock.module("../src/main/config.ts", {
  namedExports: {
    REMOTE_NOT_CONFIGURED: "not configured",
    config: {
      remoteReady: true,
      webOrigin: "https://example.test",
      protocolScheme: "opendram",
      refreshIntervalMs: 3600000,
      accessTtlMs: 3600000,
      refreshTtlMs: 86400000,
    },
  },
});
const { AuthManager } = await import("../src/main/auth.ts");
const { config } = await import("../src/main/config.ts");
const { api, ApiError, NetworkError } = await import("../src/main/api.ts");
const { registration } = await import("../src/main/store.ts");
const { clearSession, loadSession, saveSession } =
  await import("../src/main/tokens.ts");
const tokens = {
  access_token: "access",
  refresh_token: "refresh",
  expires_at: new Date(Date.now() + 3600000).toISOString(),
  user: { id: "user", email: "user@example.test" },
  tenant: { id: "tenant", displayName: "Test account" },
};
function session() {
  return {
    accessToken: "access",
    refreshToken: "refresh",
    accessExpiresAt: Date.now() + 3600000,
    refreshExpiresAt: Date.now() + 86400000,
    user: tokens.user,
    tenant: tokens.tenant,
    devMode: false,
  };
}
function callback(scheme = "opendram") {
  const state = new URL(authWindow.url).searchParams.get("state");
  return `${scheme}://auth/callback?token=clerk-token&state=${state}`;
}
beforeEach(() => {
  mock.restoreAll();
  encryption = true;
  clearedPartitions.length = 0;
  clearSession();
  registration().set({ hasRegisteredAccount: false });
  mock.method(api, "exchange", async () => tokens);
  mock.method(api, "refresh", async () => tokens);
  mock.method(api, "revoke", async () => {});
  mock.method(api, "meDesktop", async () => {
    throw new Error("No entitlements");
  });
});
after(() => rmSync(userData, { recursive: true, force: true }));

test("new installations start as guests without registering", async () => {
  const auth = new AuthManager();
  assert.equal(auth.status().initialized, false);
  const status = await auth.start();
  assert.equal(status.initialized, true);
  assert.equal(status.state, "signedOut");
  assert.equal(status.hasRegisteredAccount, false);
  assert.equal(api.refresh.mock.callCount(), 0);
});

test("development builds use the dev token only against a local API", async (t) => {
  electronApp.isPackaged = false;
  config.devAuth = "auto";
  config.clerkPublishableKey = "";
  t.after(() => {
    electronApp.isPackaged = true;
    delete config.devAuth;
    delete config.clerkPublishableKey;
    delete config.apiUrl;
  });
  const devToken = mock.method(api, "devToken", async () => ({
    access_token: "dev-access",
  }));

  config.apiUrl = "https://api.example.test";
  const hosted = new AuthManager();
  await hosted.start();
  assert.equal(hosted.status().devMode, false);
  authWindow = undefined;
  const pending = hosted.signIn();
  assert.equal(new URL(authWindow.url).pathname, "/desktop/sign-in");
  authWindow.close();
  await pending;
  assert.equal(devToken.mock.callCount(), 0);

  config.apiUrl = "http://localhost:3000";
  const local = new AuthManager();
  await local.start();
  assert.equal(local.status().devMode, true);
  assert.equal((await local.signIn()).state, "signedIn");
  assert.equal(devToken.mock.callCount(), 1);
});

test("cancelled sign-up does not mark the installation as registered", async () => {
  const auth = new AuthManager();
  await auth.start();
  const pending = auth.signIn("signUp");
  assert.equal(new URL(authWindow.url).searchParams.get("mode"), "signUp");
  authWindow.close();
  assert.equal((await pending).hasRegisteredAccount, false);
  assert.equal((await new AuthManager().start()).hasRegisteredAccount, false);
});

test("failed sign-up does not mark the installation as registered", async () => {
  api.exchange.mock.mockImplementation(async () => {
    throw new ApiError(401, null, "Rejected");
  });
  const auth = new AuthManager();
  await auth.start();
  const pending = auth.signIn("signUp");
  await auth.handleCallback(callback());
  const status = await pending;
  assert.equal(status.state, "signedOut");
  assert.equal(status.hasRegisteredAccount, false);
  assert.equal(status.lastError, "Rejected");
});

for (const mode of ["signUp", "signIn"]) {
  test(`successful ${mode} is remembered on disk after sign-out and relaunch`, async () => {
    const auth = new AuthManager();
    await auth.start();
    const pending = auth.signIn(mode);
    await auth.handleCallback(callback());
    const status = await pending;
    assert.equal(status.state, "signedIn");
    assert.equal(status.hasRegisteredAccount, true);
    await auth.signOut();
    assert.deepEqual(
      JSON.parse(readFileSync(path.join(userData, "account.json"), "utf8")),
      { hasRegisteredAccount: true },
    );
    const restarted = await new AuthManager().start();
    assert.equal(restarted.state, "signedOut");
    assert.equal(restarted.hasRegisteredAccount, true);
  });
}

test("startup waits for silent refresh before deciding whether sign-in is needed", async () => {
  saveSession(session());
  let finishRefresh;
  api.refresh.mock.mockImplementation(
    () =>
      new Promise((resolve) => {
        finishRefresh = resolve;
      }),
  );
  const auth = new AuthManager();
  const starting = auth.start();
  assert.equal(auth.status().initialized, false);
  finishRefresh(tokens);
  const status = await starting;
  assert.equal(status.initialized, true);
  assert.equal(status.state, "signedIn");
  await auth.signOut();
});

test("offline sessions retain local access and registration history", async () => {
  saveSession(session());
  api.refresh.mock.mockImplementation(async () => {
    throw new NetworkError("Offline");
  });
  const auth = new AuthManager();
  const status = await auth.start();
  assert.equal(status.state, "offlineGrace");
  assert.equal(status.initialized, true);
  assert.equal(status.hasRegisteredAccount, true);
  await auth.signOut();
});

test("rejected sessions finish startup as expired registered accounts", async () => {
  saveSession(session());
  api.refresh.mock.mockImplementation(async () => {
    throw new ApiError(401, null, "Expired");
  });
  const auth = new AuthManager();
  const status = await auth.start();
  assert.equal(status.state, "expired");
  assert.equal(status.initialized, true);
  assert.equal(status.hasRegisteredAccount, true);
  await auth.signOut();
});

test("sign-out clears the hosted sign-in session so the next sign-in starts fresh", async () => {
  const auth = new AuthManager();
  await auth.start();
  const pending = auth.signIn("signIn");
  await auth.handleCallback(callback());
  await pending;
  await auth.signOut();
  assert.deepEqual(clearedPartitions, ["persist:auth"]);
});

test("tokens are never written in plaintext", async () => {
  saveSession(session());
  const stored = readFileSync(path.join(userData, "auth.bin"), "utf8");
  assert.ok(stored.startsWith("enc:"));

  clearSession();
  encryption = false;
  saveSession(session());
  assert.equal(existsSync(path.join(userData, "auth.bin")), false);
});
