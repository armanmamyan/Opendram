/**
 * Release build: checks the release configuration, then runs
 * `electron-vite build` and `electron-builder`.
 *
 *   node scripts/dist.mjs [--mac|--win] [--arm64|--x64] [--local]
 *
 * A release needs https service origins baked into the binary and an https
 * update feed. Signing and notarization are optional for now: without them
 * the build only warns. `--local` (or
 * OPENDRAM_LOCAL_BUILD=1) skips the checks for a smoke-test build that is
 * unsigned, has no update feed and must not be distributed.
 *
 * Environment:
 *   MAIN_VITE_API_URL, MAIN_VITE_WEB_ORIGIN   https origins (env or .env.production)
 *   OPENDRAM_UPDATE_URL                       https generic update feed (env or .env.production)
 *   macOS notarization, optional (one of):
 *     APPLE_API_KEY + APPLE_API_KEY_ID + APPLE_API_ISSUER
 *     APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID
 *     APPLE_KEYCHAIN_PROFILE
 *   Windows signing, optional: WIN_CSC_LINK or CSC_LINK (+ password)
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "electron-vite";

const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const local =
  args.includes("--local") || process.env.OPENDRAM_LOCAL_BUILD === "1";
const targets = args.filter((a) => a === "--mac" || a === "--win");
const arches = args.filter((a) => a === "--arm64" || a === "--x64");
const forMac =
  targets.length === 0
    ? process.platform === "darwin"
    : targets.includes("--mac");
const forWin =
  targets.length === 0
    ? process.platform === "win32"
    : targets.includes("--win");

const env = {
  ...loadEnv("production", appDir, ["MAIN_VITE_", "OPENDRAM_"]),
  ...process.env,
};
const has = (...names) => names.every((n) => Boolean(env[n]?.trim()));
const isHttps = (raw) => {
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
};

const problems = [];
const warnings = [];
for (const name of ["MAIN_VITE_API_URL", "MAIN_VITE_WEB_ORIGIN"]) {
  if (!isHttps(env[name] ?? ""))
    problems.push(
      `${name} must be an https origin (got ${env[name] || "nothing"}).`,
    );
}
const updateUrl = env.OPENDRAM_UPDATE_URL?.trim() ?? "";
if (!isHttps(updateUrl))
  problems.push("OPENDRAM_UPDATE_URL must be the https update feed.");
// APPLE_API_KEY is the path of the .p8 key. A path that no longer resolves
// only fails at the notarize step, after the whole build, so check it here.
// A key of the same id kept in the local notarization/ folder is used instead.
if (forMac && has("APPLE_API_KEY") && !existsSync(env.APPLE_API_KEY.trim())) {
  const localKey = path.join(
    appDir,
    "notarization",
    `AuthKey_${env.APPLE_API_KEY_ID?.trim()}.p8`,
  );
  if (existsSync(localKey)) {
    warnings.push(
      `APPLE_API_KEY points to a missing file (${env.APPLE_API_KEY}). Using ${path.relative(appDir, localKey)} instead.`,
    );
    env.APPLE_API_KEY = process.env.APPLE_API_KEY = localKey;
  } else {
    problems.push(
      `APPLE_API_KEY points to a file that does not exist (${env.APPLE_API_KEY}).`,
    );
  }
}
if (
  forMac &&
  !has("APPLE_API_KEY", "APPLE_API_KEY_ID", "APPLE_API_ISSUER") &&
  !has("APPLE_ID", "APPLE_APP_SPECIFIC_PASSWORD", "APPLE_TEAM_ID") &&
  !has("APPLE_KEYCHAIN_PROFILE")
)
  warnings.push(
    "macOS: not notarized. Users must allow the app on first open, and it cannot update itself.",
  );
if (forWin && !has("WIN_CSC_LINK") && !has("CSC_LINK"))
  warnings.push(
    'Windows: not signed. The installer shows "Publisher: Unknown" and a SmartScreen warning.',
  );

if (problems.length && !local) {
  console.error("Release configuration is incomplete:\n");
  for (const p of problems) console.error(`  • ${p}`);
  console.error(
    "\nSet the values above, or pass --local for an unsigned smoke-test build that must not be distributed.",
  );
  process.exit(1);
}
if (problems.length && local)
  console.warn(
    "Local build: unsigned, no update feed, sign-in disabled unless https origins are set. Do not distribute.",
  );
else for (const w of warnings) console.warn(`Warning: ${w}`);

function run(cmd, cmdArgs) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd: appDir,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

run("electron-vite", ["build"]);

// Architectures come from electron-builder.yml (macOS: arm64 + x64,
// Windows: x64). --arm64 / --x64 narrow a build to one arch, e.g. a quick
// local smoke test; a release should build every arch in one run.
const builderArgs = [...targets, ...arches];
if (isHttps(updateUrl)) {
  builderArgs.push(
    "-c.publish.provider=generic",
    `-c.publish.url=${updateUrl}`,
    "-c.publish.channel=latest",
  );
}
builderArgs.push("--publish", "never");
run("electron-builder", builderArgs);
