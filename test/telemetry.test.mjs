import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, beforeEach, mock, test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "open-dram-telemetry-"));
after(() => rmSync(dir, { recursive: true, force: true }));

mock.module("electron", {
  namedExports: {
    app: {
      isPackaged: true,
      getPath: () => dir,
      getVersion: () => "1.2.3",
    },
  },
});

const config = {
  apiUrl: "https://api.test",
  remoteReady: true,
  telemetry: "auto",
};
mock.module("../src/main/config.ts", { namedExports: { config } });

const { Telemetry } = await import("../src/main/telemetry.ts");
const { settings, telemetryState } = await import("../src/main/store.ts");
const { stackFrames, errorName, sizeBucket } =
  await import("../src/shared/telemetry.ts");

let sent = [];
let fail = false;
globalThis.fetch = async (url, init) => {
  if (fail) throw new Error("offline");
  sent.push({
    url,
    auth: init.headers.authorization ?? null,
    body: JSON.parse(init.body),
  });
  return { ok: true, status: 202 };
};

let token = null;
const auth = {
  status: () => ({ plan: "free", state: token ? "signedIn" : "signedOut" }),
  accessToken: () => token,
};

function fresh() {
  const t = new Telemetry({ auth });
  t.start();
  return t;
}

const names = () => sent.flatMap((b) => b.body.events.map((e) => e.name));

beforeEach(async () => {
  sent = [];
  fail = false;
  token = null;
  config.telemetry = "auto";
  settings().set({ telemetry: true, locale: "hy", deskRole: "owner" });
  telemetryState().set({
    installId: null,
    lastActiveDay: null,
    milestones: [],
    queue: [],
  });
});

test("first launch reports install, daily activity, then batches ops", async () => {
  const t = fresh();
  t.recordOp("vault.open", 12, null);
  t.recordOp("vault.open", 80, "VAULT_LOCKED");
  t.recordOp("tx.post", 5, null);
  await t.flush();
  await t.stop();

  assert.equal(sent.length, 1);
  const batch = sent[0].body;
  assert.equal(sent[0].url, "https://api.test/v1/telemetry");
  assert.match(batch.installId, /^[0-9a-f-]{36}$/);
  assert.equal(batch.appVersion, "1.2.3");
  assert.deepEqual(names(), ["funnel", "app.active", "ops.rollup"]);
  const active = batch.events[1].props;
  assert.equal(active.locale, "hy");
  assert.equal(active.signedIn, false);
  assert.deepEqual(batch.events[2].props.ops["vault.open"], {
    n: 2,
    failed: 1,
    ms95: 80,
    codes: { VAULT_LOCKED: 1 },
  });
  assert.equal(sent[0].auth, null);
});

test("app.active and funnel steps are sent once per day / install", async () => {
  const t = fresh();
  t.markActive();
  t.milestone("installed");
  t.milestone("vault_created");
  t.milestone("vault_created");
  await t.flush();
  await t.stop();
  const again = fresh();
  await again.flush();
  await again.stop();
  assert.deepEqual(names(), ["funnel", "app.active", "funnel"]);
});

test("signed-in batches carry the access token", async () => {
  token = "tok";
  const t = fresh();
  await t.flush();
  await t.stop();
  assert.equal(sent[0].auth, "Bearer tok");
});

test("undelivered events survive a restart", async () => {
  fail = true;
  const t = fresh();
  t.track("engine.crashed", { exitCode: 1 });
  await t.flush();
  await t.stop();
  assert.equal(sent.length, 0);
  const stored = JSON.parse(readFileSync(path.join(dir, "telemetry.json")));
  assert.ok(stored.queue.some((e) => e.name === "engine.crashed"));

  fail = false;
  const next = fresh();
  await next.flush();
  await next.stop();
  assert.ok(names().includes("engine.crashed"));
  assert.deepEqual(telemetryState().get().queue, []);
});

test("turning reports off sends nothing and drops what was queued", async () => {
  fail = true;
  const t = fresh();
  t.track("engine.crashed", { exitCode: 1 });
  await t.flush();
  settings().set({ telemetry: false });
  t.settingsChanged();
  fail = false;
  t.recordOp("vault.open", 1, null);
  t.track("engine.crashed", { exitCode: 2 });
  await t.flush();
  await t.stop();
  assert.equal(sent.length, 0);
  assert.deepEqual(telemetryState().get().queue, []);
});

test("builds with telemetry off never send", async () => {
  config.telemetry = "off";
  const t = fresh();
  assert.equal(t.available, false);
  t.track("engine.crashed", { exitCode: 1 });
  await t.flush();
  await t.stop();
  assert.equal(sent.length, 0);
});

test("a main-process crash is written to disk before the process dies", () => {
  const t = fresh();
  const err = new TypeError("Cannot read properties of John Smith");
  err.stack = [
    "TypeError: Cannot read properties of John Smith",
    "    at handle (/Users/jane/Applications/Open Dram.app/Contents/Resources/app.asar/out/main/index.js:812:15)",
    "    at node:internal/process/task_queues:95:5",
    "    at Object.<anonymous> (C:\\Users\\jane\\AppData\\Local\\open-dram\\resources\\app.asar\\out\\main\\index.js:9:1)",
    "    at x (/Users/jane/app/node_modules/dep/index.js:1:1)",
  ].join("\n");
  t.mainCrashed(err, "uncaughtException");
  const stored = JSON.parse(readFileSync(path.join(dir, "telemetry.json")));
  const event = stored.queue.find((e) => e.name === "error");
  assert.deepEqual(event.props, {
    source: "main",
    kind: "uncaughtException",
    name: "TypeError",
    frames: ["index.js:812:15", "index.js:9:1"],
  });
  assert.doesNotMatch(JSON.stringify(stored.queue), /jane|John/);
});

test("renderer error names that are not error class names are replaced", async () => {
  const t = fresh();
  t.error("renderer", "error", "John Smith", undefined);
  t.error("renderer", "error", "CaspError", undefined);
  await t.stop();
  const errors = sent
    .flatMap((b) => b.body.events)
    .filter((e) => e.name === "error")
    .map((e) => e.props.name);
  assert.deepEqual(errors, ["Error", "CaspError"]);
});

test("helpers", () => {
  assert.deepEqual(stackFrames(undefined), []);
  assert.equal(errorName("a reason string"), "string");
  assert.equal(errorName(new RangeError("x")), "RangeError");
  assert.deepEqual([0, 1, 9, 10, 999, 1000, 10_000].map(sizeBucket), [
    "0",
    "1-9",
    "1-9",
    "10-99",
    "100-999",
    "1k-9k",
    "10k+",
  ]);
});
