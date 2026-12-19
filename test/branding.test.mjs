import assert from "node:assert/strict";
import { test, mock, after } from "node:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
const registrations = [];
mock.module("electron", {
  namedExports: {
    app: {
      isPackaged: true,
      setAsDefaultProtocolClient: (scheme) => registrations.push(scheme),
    },
  },
});
const { parseDeepLink, deepLinkFromArgv, registerProtocol } =
  await import("../src/main/protocol.ts");
after(() => rmSync(dir, { recursive: true, force: true }));
test("the sign-in destination is supported, arbitrary redirects are rejected", () => {
  const callback = "opendram://auth/callback";
  assert.equal(desktopCallback(callback), callback);
  assert.equal(parseDeepLink(callback + "?state=test").kind, "auth");
  assert.equal(
    deepLinkFromArgv(["app", "opendram://open?path=%2Fvault"]).path,
    "/vault",
  );
  for (const value of [
    undefined,
    "https://example.com",
    "opendram://auth/callback.evil",
    "regtech://auth/callback",
  ])
    assert.equal(desktopCallback(value), "opendram://auth/callback");
  assert.equal(parseDeepLink("https://auth/callback"), null);
  registerProtocol();
  assert.deepEqual(registrations, ["opendram"]);
  assert.equal(parseDeepLink("regtech://auth/callback"), null);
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
