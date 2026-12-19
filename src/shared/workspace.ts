import type { DeskRole } from "@apollo/engine/schema";

export const workspaceApi = "opendram-workspace-v1";
export const workspaceSetupApi = "opendram-setup-v1";

export const neonFunction = "opendramworkspacev1";
export const neonBucket = "opendram-evidence";

export interface WorkspaceConnection {
  provider?: "supabase" | "neon";
  origin?: string;
  project: string;
  publishableKey: string;
}

/** A workspace this device remembers, signed in or not. */
export interface SavedWorkspaceInfo extends WorkspaceConnection {
  name: string;
  email: string;
  signedIn: boolean;
}

export interface WorkspaceProfile {
  id: string;
  name: string;
  role: DeskRole;
  email: string;
  seatLimit: number;
  initialized: boolean;
  revision: string;
}

export interface WorkspaceSessionInfo extends WorkspaceConnection {
  profile: WorkspaceProfile;
  offline?: boolean;
}

export interface WorkspaceRoster {
  seatLimit: number;
  occupied: number;
  members: { id: string; email: string; role: DeskRole }[];
  invites: { id: string; email: string; role: DeskRole; expiresAt: string }[];
}

export interface WorkspaceSetupInput extends WorkspaceConnection {
  token: string;
  name: string;
  email: string;
  seatLimit: number;
}

/**
 * A workspace setup the owner left before it finished. Holds what they typed
 * (never the access token) and, once the project is provisioned, the owner's
 * one-time activation link, so setup continues where it stopped.
 */
export interface WorkspaceSetupDraft extends WorkspaceConnection {
  name: string;
  email: string;
  seatLimit: number;
  link?: string;
  savedAt: number;
}

export interface WorkspaceInvite extends WorkspaceConnection {
  id: string;
  token: string;
  claim: string;
  workspaceId?: string;
  type: "invite" | "magiclink" | "recovery";
}

export function projectReference(input: string): string {
  const value = input.trim();
  const match =
    /^https:\/\/([a-z]{20})\.supabase\.co\/?$/i.exec(value) ??
    /^https:\/\/supabase\.com\/dashboard\/project\/([a-z]{20})(?:\/[^?#]*)?$/i.exec(
      value,
    );
  return match?.[1]?.toLowerCase() ?? value;
}

export function validProject(project: string): boolean {
  return /^[a-z]{20}$/.test(project);
}

export function validPublicKey(key: string): boolean {
  return /^sb_publishable_[A-Za-z0-9_-]{16,100}$/.test(key);
}

// The prefix identifies the token format. Supabase enforces the actual scope.
export function validScopedPat(token: string): boolean {
  return /^sbp_fc[A-Za-z0-9_-]+$/.test(token);
}

export function workspaceOrigin(project: string): string {
  if (!validProject(project))
    throw new Error("Invalid Supabase project reference");
  return `https://${project}.supabase.co`;
}

export function neonOrigin(value: string): string {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !new RegExp(
      `^br-[a-z0-9-]+-${neonFunction}\\.compute\\.c-[0-9]+\\.[a-z0-9-]+\\.aws\\.neon\\.tech$`,
    ).test(url.hostname)
  )
    throw new Error("Invalid Neon workspace URL");
  return url.origin;
}

/** The address that receives a member's email and password. */
export function workspaceHost(target: WorkspaceConnection): string {
  return new URL(
    target.provider === "neon"
      ? neonOrigin(target.origin ?? "")
      : workspaceOrigin(target.project),
  ).host;
}

export function connectionKey(target: WorkspaceConnection): string {
  return target.provider === "neon"
    ? neonOrigin(target.origin ?? "")
    : target.project;
}

export function neonStagingUrl(
  value: string,
  origin: string,
  id: string,
): string {
  const url = new URL(value);
  const functionUrl = new URL(neonOrigin(origin));
  const storageHost = functionUrl.hostname.replace(
    `-${neonFunction}.compute.`,
    ".storage.",
  );
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.hash ||
    url.hostname !== storageHost ||
    url.pathname !== `/${neonBucket}/staging/${id}` ||
    !url.searchParams.has("X-Amz-Signature")
  )
    throw new Error("Invalid Neon upload URL");
  return url.href;
}

export function joinLink(invite: WorkspaceInvite): string {
  if (invite.provider === "neon") {
    const fields = new URLSearchParams({
      provider: "neon",
      origin: neonOrigin(invite.origin ?? ""),
      workspace: invite.workspaceId ?? "",
      id: invite.id,
      token: invite.token,
      type: invite.type,
    });
    if (invite.project) fields.set("project", invite.project);
    return `opendram://workspace/join#${fields}`;
  }
  const fields = new URLSearchParams({
    project: invite.project,
    key: invite.publishableKey,
    id: invite.id,
    token: invite.token,
    claim: invite.claim,
    type: invite.type,
  });
  return `opendram://workspace/join#${fields}`;
}

function linkFields(raw: string, path: "/join" | "/sign-in"): URLSearchParams {
  const url = new URL(raw.trim());
  if (
    url.protocol !== "opendram:" ||
    url.host !== "workspace" ||
    url.pathname !== path ||
    url.username ||
    url.password ||
    url.search
  )
    throw new Error("Invalid Open Dram workspace link");
  return new URLSearchParams(url.hash.slice(1));
}

/**
 * Tells another device where the workspace is. Reusable and free of secrets:
 * the member still needs their own email and password.
 */
export function signInLink(target: WorkspaceConnection): string {
  const fields = new URLSearchParams(
    target.provider === "neon"
      ? { provider: "neon", origin: neonOrigin(target.origin ?? "") }
      : { project: target.project, key: target.publishableKey },
  );
  return `opendram://workspace/sign-in#${fields}`;
}

export function parseSignInLink(raw: string): WorkspaceConnection {
  const fields = linkFields(raw, "/sign-in");
  const provider = fields.get("provider");
  if (provider === "neon")
    return {
      provider,
      origin: neonOrigin(fields.get("origin") ?? ""),
      project: "",
      publishableKey: "",
    };
  const project = fields.get("project") ?? "";
  const publishableKey = fields.get("key") ?? "";
  if (
    (provider !== null && provider !== "supabase") ||
    !validProject(project) ||
    !validPublicKey(publishableKey)
  )
    throw new Error("Invalid Open Dram workspace link");
  return { provider: "supabase", project, publishableKey };
}

/** The connection in a sign-in link, or null when `raw` is any other text. */
export function readSignInLink(raw: string): WorkspaceConnection | null {
  try {
    return parseSignInLink(raw);
  } catch {
    return null;
  }
}

export function parseWorkspaceInvite(raw: string): WorkspaceInvite {
  const fields = linkFields(raw, "/join");
  const project = fields.get("project") ?? "";
  const publishableKey = fields.get("key") ?? "";
  const id = fields.get("id") ?? "";
  const token = fields.get("token") ?? "";
  const claim = fields.get("claim") ?? "";
  const type = fields.get("type");
  const provider = fields.get("provider");
  if (provider === "neon") {
    const workspaceId = fields.get("workspace") ?? "";
    const validId = (value: string) =>
      /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
    if (
      !validId(workspaceId) ||
      !validId(id) ||
      !/^[a-f0-9]{64}$/.test(token) ||
      (type !== "invite" && type !== "recovery")
    )
      throw new Error("Invalid Open Dram workspace link");
    return {
      provider,
      origin: neonOrigin(fields.get("origin") ?? ""),
      project: /^[a-z0-9-]{1,60}$/.test(project) ? project : "",
      publishableKey: "",
      workspaceId,
      id,
      token,
      claim: "",
      type,
    };
  }
  if (
    (provider !== null && provider !== "supabase") ||
    !validProject(project) ||
    !validPublicKey(publishableKey) ||
    !/^[\da-f-]{36}$/i.test(id) ||
    !/^[\w-]{32,150}$/.test(token) ||
    !/^[\da-f]{64}$/i.test(claim) ||
    (type !== "invite" && type !== "magiclink" && type !== "recovery")
  )
    throw new Error("Invalid Open Dram workspace link");
  return { project, publishableKey, id, token, claim, type };
}

/** Where Supabase Auth sends the browser after a password reset email. */
export const resetRedirect = "opendram://workspace/reset";

export type ResetLink =
  /** The link from the email, not opened yet. */
  | { kind: "token"; token: string }
  /** Where the browser lands after the link was opened. */
  | { kind: "session"; refreshToken: string }
  /** Supabase rejected the link: expired or already used. */
  | { kind: "rejected" };

/**
 * Reads a password reset link, or null when `raw` is any other text. Accepts
 * the app link, the emailed link, and the page address a project without the
 * app redirect ends on. It names no workspace: main matches it to the request.
 */
export function readResetLink(raw: string): ResetLink | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const inApp = url.protocol === "opendram:";
  if (
    inApp
      ? url.host !== "workspace" || url.pathname !== "/reset"
      : url.protocol !== "https:" && url.protocol !== "http:"
  )
    return null;
  const fields = new URLSearchParams(url.hash.slice(1));
  if (fields.has("error_code")) return { kind: "rejected" };
  if (fields.get("type") === "recovery") {
    const refreshToken = fields.get("refresh_token") ?? "";
    return /^[\w.-]{8,512}$/.test(refreshToken)
      ? { kind: "session", refreshToken }
      : null;
  }
  const token = url.searchParams.get("token") ?? "";
  return !inApp &&
    url.searchParams.get("type") === "recovery" &&
    /^[\w-]{32,150}$/.test(token)
    ? { kind: "token", token }
    : null;
}

/** The one-time code from a reset email, or null when `raw` is anything else. */
export function readResetCode(raw: string): string | null {
  const code = raw.replace(/\s/g, "");
  // Supabase projects can configure the length. Leading zeroes count.
  return /^[0-9]{6,10}$/.test(code) ? code : null;
}

export interface WorkspaceAiReview {
  changes: { name: string; before: string; after: string }[];
}

/** True when both point at the same workspace, even if one is half-typed. */
export function sameConnection(
  a: WorkspaceConnection,
  b: WorkspaceConnection,
): boolean {
  try {
    return connectionKey(a) === connectionKey(b);
  } catch {
    return a.project === b.project;
  }
}

/** Shape check for a setup draft read from disk or sent by the renderer. */
export function validSetupDraft(value: unknown): value is WorkspaceSetupDraft {
  if (!value || typeof value !== "object") return false;
  const draft = value as Record<string, unknown>;
  const text = (key: string, max: number) =>
    typeof draft[key] === "string" && (draft[key] as string).length <= max;
  if (
    !text("name", 120) ||
    !text("email", 320) ||
    !text("project", 512) ||
    !text("publishableKey", 512) ||
    (draft.origin !== undefined && !text("origin", 512)) ||
    (draft.provider !== undefined &&
      draft.provider !== "supabase" &&
      draft.provider !== "neon") ||
    !Number.isSafeInteger(draft.seatLimit) ||
    !Number.isSafeInteger(draft.savedAt)
  )
    return false;
  if (draft.link === undefined) return true;
  if (typeof draft.link !== "string") return false;
  try {
    parseWorkspaceInvite(draft.link);
    return true;
  } catch {
    return false;
  }
}
