import { app } from "electron";
import { isHttpsUrl } from "./guards.ts";

/**
 * Build-time and runtime configuration for the desktop host.
 * electron-vite exposes MAIN_VITE_* variables on import.meta.env. In
 * development process.env overrides them; packaged builds only trust the
 * values baked in at build time, so a launch environment cannot redirect
 * sign-in or token exchange to another server.
 */
function env(name: string, fallback: string): string {
  if (!app.isPackaged) {
    const fromProcess = process.env[name];
    if (fromProcess && fromProcess.trim()) return fromProcess.trim();
  }
  const fromBuild = (
    import.meta.env as unknown as Record<string, string | undefined>
  )[name];
  return fromBuild && fromBuild.trim() ? fromBuild.trim() : fallback;
}

const apiUrl = env("MAIN_VITE_API_URL", "http://localhost:3000");
const webOrigin = env("MAIN_VITE_WEB_ORIGIN", "http://localhost:8080");

export const config = {
  /** apollo-be origin. */
  apiUrl,
  /** Hosted CASP web origin that serves /desktop/sign-in (Clerk page). */
  webOrigin,
  /**
   * False when a packaged build was made without https service origins
   * (e.g. the localhost development defaults). Sign-in, token exchange and
   * help links are then disabled instead of talking to the wrong server.
   */
  remoteReady: !app.isPackaged || (isHttpsUrl(apiUrl) && isHttpsUrl(webOrigin)),
  neonPilot: env("MAIN_VITE_NEON_PILOT", "false") === "true",
  /** Clerk publishable key; only public material ships in the binary. */
  clerkPublishableKey: env("MAIN_VITE_CLERK_PUBLISHABLE_KEY", ""),
  /** Future: flip to open the hosted billing portal instead of Coming soon. */
  hostedPortalEnabled:
    env("MAIN_VITE_HOSTED_PORTAL_ENABLED", "false") === "true",
  /**
   * Development only: when no Clerk key is configured and the API runs on
   * this computer, sign in with apollo-be's dev-token endpoint so the app is
   * usable without an IdP. "true" forces it for any API, "false" turns it
   * off. Never used in packaged builds.
   */
  devAuth: env("MAIN_VITE_DEV_AUTH", "auto"),
  /**
   * Usage and error reports. "auto": packaged builds only, unless the user
   * turns them off. "off": never (e.g. enterprise builds; the toggle is
   * hidden). "on": also from development builds.
   */
  telemetry: env("MAIN_VITE_TELEMETRY", "auto") as "auto" | "on" | "off",
  /** Access token lifetime mirrors apollo-be (8h). Refresh runs every 6h. */
  refreshIntervalMs: 6 * 60 * 60 * 1000,
  accessTtlMs: 8 * 60 * 60 * 1000,
  refreshTtlMs: 30 * 24 * 60 * 60 * 1000,
  protocolScheme: "opendram",
} as const;

/** Shown when a packaged build has no production service origins. */
export const REMOTE_NOT_CONFIGURED =
  "Sign-in is not configured in this build of Open Dram.";
