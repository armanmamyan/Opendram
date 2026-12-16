import assert from "node:assert/strict";
import { test, mock, after } from "node:test";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { desktopCallback } from "./fixtures/desktop-callback.ts";

function icoSizes(buf) {
  const count = buf.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const width = buf[6 + i * 16];
    sizes.push(width === 0 ? 256 : width);
  }
  return sizes;
}
const dir = mkdtempSync(path.join(tmpdir(), "open-dram-branding-"));
let userData = path.join(dir, "Open Dram");
const registrations = [];
mock.module("electron", {
  namedExports: {
    app: {
      isPackaged: true,
      getPath: (name) => (name === "appData" ? dir : userData),
      setPath: (name, value) => {
        assert.equal(name, "userData");
        userData = value;
      },
      setAsDefaultProtocolClient: (scheme) => registrations.push(scheme),
    },
  },
});
const { preserveUserData } = await import("../src/main/user-data.ts");
const { parseDeepLink, deepLinkFromArgv, registerProtocol } =
  await import("../src/main/protocol.ts");
after(() => rmSync(dir, { recursive: true, force: true }));
test("new and legacy sign-in destinations are supported, arbitrary redirects are rejected", () => {
  for (const scheme of ["opendram", "regtech"]) {
    const callback = `${scheme}://auth/callback`;
    assert.equal(desktopCallback(callback), callback);
    assert.equal(parseDeepLink(callback + "?state=test").kind, "auth");
    assert.equal(
      deepLinkFromArgv(["app", `${scheme}://open?path=%2Fvault`]).path,
      "/vault",
    );
  }
  for (const value of [
    undefined,
    "https://example.com",
    "opendram://auth/callback.evil",
    "regtech://auth/callback?redirect=evil",
  ])
    assert.equal(desktopCallback(value), "opendram://auth/callback");
  assert.equal(parseDeepLink("https://auth/callback"), null);
  registerProtocol();
  assert.deepEqual(registrations, ["opendram", "regtech"]);
});
test("new installations use the new profile; previous accounts and settings remain reachable", () => {
  preserveUserData();
  assert.equal(userData, path.join(dir, "Open Dram"));
  const legacy = path.join(dir, "RegTech");
  mkdirSync(legacy);
  writeFileSync(path.join(legacy, "account.json"), "{}");
  preserveUserData();
  assert.equal(userData, legacy);
  userData = path.join(dir, "Open Dram");
  mkdirSync(userData);
  writeFileSync(path.join(userData, "settings.json"), "{}");
  preserveUserData();
  assert.equal(userData, path.join(dir, "Open Dram"));
  userData = path.join(dir, "custom-profile");
  preserveUserData();
  assert.equal(userData, path.join(dir, "custom-profile"));
});
test("Windows installer icon includes the sizes Explorer and the taskbar actually draw", () => {
  const ico = readFileSync(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "../build/icon.ico",
    ),
  );
  const sizes = icoSizes(ico);
  for (const need of [16, 24, 32, 48, 64, 256])
    assert.ok(sizes.includes(need), `missing ${need}px`);
});
