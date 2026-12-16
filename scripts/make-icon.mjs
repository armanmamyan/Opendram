#!/usr/bin/env node
/** Publish the approved OpenDram artwork; never regenerate the former placeholder. */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const brandDir = path.join(appDir, "build/brand");
const desktopPublic = path.join(appDir, "src/renderer/public");
const macPng = path.join(brandDir, "opendram-icon-mac.png");
copyFileSync(
  path.join(brandDir, "opendram-icon.png"),
  path.join(appDir, "build/icon.png"),
);
if (process.platform === "darwin") {
  const masked = spawnSync(
    "swift",
    [
      path.join(appDir, "scripts/mask-mac-icon.swift"),
      path.join(brandDir, "opendram-icon.png"),
      macPng,
    ],
    { stdio: "inherit" },
  );
  if (masked.status !== 0) process.exit(masked.status ?? 1);
  const iconset = path.join(tmpdir(), "opendram-icon.iconset");
  rmSync(iconset, { recursive: true, force: true });
  mkdirSync(iconset, { recursive: true });
  const sizes = [
    ["icon_16x16.png", 16],
    ["icon_16x16@2x.png", 32],
    ["icon_32x32.png", 32],
    ["icon_32x32@2x.png", 64],
    ["icon_128x128.png", 128],
    ["icon_128x128@2x.png", 256],
    ["icon_256x256.png", 256],
    ["icon_256x256@2x.png", 512],
    ["icon_512x512.png", 512],
    ["icon_512x512@2x.png", 1024],
  ];
  for (const [name, size] of sizes) {
    const sliced = spawnSync(
      "sips",
      [
        "-z",
        String(size),
        String(size),
        macPng,
        "--out",
        path.join(iconset, name),
      ],
      { stdio: "inherit" },
    );
    if (sliced.status !== 0) process.exit(sliced.status ?? 1);
  }
  const icns = spawnSync(
    "iconutil",
    ["-c", "icns", iconset, "-o", path.join(appDir, "build/icon.icns")],
    { stdio: "inherit" },
  );
  if (icns.status !== 0) process.exit(icns.status ?? 1);
}
if (existsSync(macPng)) {
  copyFileSync(macPng, path.join(appDir, "build/icon-mac.png"));
}
// Windows picks the closest *smaller* ICO frame. A 32+256-only file makes
// Explorer, the taskbar and the installer upscale 32px (blur). PNG-backed
// frames are fine on current Windows; the sizes themselves are not optional.
const icoSizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const iconSource = path.join(brandDir, "opendram-icon.png");
if (process.platform === "darwin") {
  for (const size of icoSizes) {
    const sliced = spawnSync(
      "sips",
      [
        "-z",
        String(size),
        String(size),
        iconSource,
        "--out",
        path.join(brandDir, `opendram-icon-${size}.png`),
      ],
      { stdio: "inherit" },
    );
    if (sliced.status !== 0) process.exit(sliced.status ?? 1);
  }
}
const entries = icoSizes.map((size) => {
  const file = path.join(brandDir, `opendram-icon-${size}.png`);
  if (!existsSync(file)) {
    throw new Error(
      `Missing ${file}. Run this script on macOS to slice sizes from opendram-icon.png.`,
    );
  }
  return { size, data: readFileSync(file) };
});
const header = Buffer.alloc(6 + 16 * entries.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(entries.length, 4);
let offset = header.length;
entries.forEach(({ size, data }, i) => {
  const pos = 6 + i * 16;
  header[pos] = header[pos + 1] = size === 256 ? 0 : size;
  header.writeUInt16LE(1, pos + 4);
  header.writeUInt16LE(32, pos + 6);
  header.writeUInt32LE(data.length, pos + 8);
  header.writeUInt32LE(offset, pos + 12);
  offset += data.length;
});
const ico = Buffer.concat([header, ...entries.map((entry) => entry.data)]);
writeFileSync(path.join(appDir, "build/icon.ico"), ico);
for (const target of [desktopPublic]) {
  mkdirSync(path.join(target, "brand"), { recursive: true });
  copyFileSync(
    path.join(brandDir, "opendram-original.png"),
    path.join(target, "brand/opendram.png"),
  );
  copyFileSync(
    path.join(brandDir, "opendram-icon-256.png"),
    path.join(target, "brand/opendram-icon.png"),
  );
  copyFileSync(
    path.join(brandDir, "opendram-icon-32.png"),
    path.join(target, "favicon.png"),
  );
  copyFileSync(
    path.join(brandDir, "opendram-icon-180.png"),
    path.join(target, "apple-touch-icon.png"),
  );
  if (existsSync(macPng)) {
    copyFileSync(macPng, path.join(target, "brand/opendram-icon-mac.png"));
  }
  writeFileSync(path.join(target, "favicon.ico"), ico);
}
console.log(
  "Published OpenDram logos, favicons, touch icons, and desktop installer icons.",
);
