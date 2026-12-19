import { app } from "electron";
import path from "node:path";
import {
  desktopProtocolSchemes,
  isDesktopProtocol,
} from "../shared/branding.ts";
import {
  parseWorkspaceInvite,
  readResetLink,
  readSignInLink,
} from "../shared/workspace.ts";
import { localVaultPath } from "./guards.ts";

export interface DeepLink {
  kind: "open" | "auth" | "workspace";
  path?: string;
  url: string;
}

/**
 * opendram://open?path=… and opendram://auth/callback?token=…&state=…
 * Open links only carry plain local absolute paths; anything else (network
 * shares, relative paths) is dropped here, before the path is ever touched.
 */
export function parseDeepLink(raw: string): DeepLink | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (!isDesktopProtocol(raw)) return null;
  if (url.host === "workspace") {
    try {
      if (!readSignInLink(raw) && !readResetLink(raw))
        parseWorkspaceInvite(raw);
      return { kind: "workspace", url: raw };
    } catch {
      return null;
    }
  }
  if (url.host === "auth") return { kind: "auth", url: raw };
  if (url.host === "open") {
    const p = localVaultPath(url.searchParams.get("path"));
    return p ? { kind: "open", path: p, url: raw } : null;
  }
  return null;
}

/** Registers the scheme with the OS. In dev on Windows/Linux this needs the electron binary + script. */
export function registerProtocol(): void {
  for (const scheme of desktopProtocolSchemes) {
    const script = process.argv[1];
    if (!app.isPackaged && process.platform !== "darwin" && script) {
      app.setAsDefaultProtocolClient(scheme, process.execPath, [
        path.resolve(script),
      ]);
    } else {
      app.setAsDefaultProtocolClient(scheme);
    }
  }
}

/** Finds a deep link in argv (Windows/Linux second-instance or first launch). */
export function deepLinkFromArgv(argv: string[]): DeepLink | null {
  for (const a of argv) {
    if (isDesktopProtocol(a)) {
      const link = parseDeepLink(a);
      if (link) return link;
    }
  }
  return null;
}
