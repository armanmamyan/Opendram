import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Pure checks the main process applies to anything the renderer or the OS
 * hands it. No Electron imports, so tests can exercise them directly.
 */

type Platform = NodeJS.Platform;

/**
 * A vault path from an `opendram://open?path=…` link. Only plain local
 * absolute paths pass: UNC shares, `\\?\` device paths and relative paths are
 * refused before anything touches the file system (a UNC path alone makes
 * Windows send the user's NTLM credentials to the share's host).
 */
export function localVaultPath(
  raw: string | null | undefined,
  platform: Platform = process.platform,
): string | null {
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  if (!p || p.length > 1024 || p.includes("\0")) return null;
  if (p.startsWith("\\\\") || p.startsWith("//")) return null;
  if (platform === "win32") {
    if (!/^[A-Za-z]:[\\/]/.test(p)) return null;
    return path.win32.normalize(p);
  }
  if (!p.startsWith("/")) return null;
  return path.posix.normalize(p);
}

/**
 * True when a URL is the app's own renderer: the bundled index.html in
 * production, or exactly the dev server's origin in development. Compared by
 * parsed origin/path, never by string prefix.
 */
export function isAppUrl(
  raw: string,
  app: { devOrigin: string | null; indexFile: string },
): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (app.devOrigin) return url.origin === app.devOrigin;
  if (url.protocol !== "file:") return false;
  const expected = pathToFileURL(app.indexFile);
  return (
    decodeURIComponent(url.pathname).toLowerCase() ===
    decodeURIComponent(expected.pathname).toLowerCase()
  );
}

/** True when `target` is `root` itself or lies inside it. */
export function isInside(
  root: string,
  target: string,
  platform: Platform = process.platform,
): boolean {
  const p = platform === "win32" ? path.win32 : path.posix;
  const rel = p.relative(p.resolve(root), p.resolve(target));
  if (rel === "") return true;
  if (rel === ".." || rel.startsWith(`..${p.sep}`)) return false;
  return !p.isAbsolute(rel);
}

/**
 * Files `shell.openPath` would execute rather than open in a viewer. Vault
 * contents can come from someone else (attachments, a shared vault), so these
 * are revealed in the file manager instead of launched.
 */
const LAUNCHABLE = new Set([
  // macOS
  ".app",
  ".command",
  ".terminal",
  ".tool",
  ".pkg",
  ".mpkg",
  ".dmg",
  ".workflow",
  ".scpt",
  ".applescript",
  ".webloc",
  ".fileloc",
  ".inetloc",
  // Windows
  ".exe",
  ".com",
  ".bat",
  ".cmd",
  ".scr",
  ".pif",
  ".msi",
  ".msp",
  ".msix",
  ".appx",
  ".appref-ms",
  ".lnk",
  ".url",
  ".hta",
  ".cpl",
  ".jar",
  ".js",
  ".jse",
  ".vbs",
  ".vbe",
  ".wsf",
  ".wsh",
  ".ps1",
  ".psm1",
  ".reg",
  ".settingcontent-ms",
  ".library-ms",
  ".scf",
  // Linux / generic
  ".sh",
  ".desktop",
  ".appimage",
  ".run",
  ".bin",
]);

export function isLaunchable(file: string): boolean {
  const ext = path.extname(file.replace(/[\\/]+$/, "")).toLowerCase();
  return LAUNCHABLE.has(ext);
}

/** Packaged builds may only talk to https origins. */
export function isHttpsUrl(raw: string): boolean {
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * True when a URL points at this computer. The development sign-in only
 * exists on a locally run API, so it is never tried against a hosted one.
 */
export function isLoopbackUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.toLowerCase();
    return (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "127.0.0.1" ||
      host === "[::1]"
    );
  } catch {
    return false;
  }
}
