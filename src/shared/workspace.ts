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

export interface WorkspaceInvite extends WorkspaceConnection {
  id: string;
  token: string;
  claim: string;
  workspaceId?: string;
  type: "invite" | "magiclink" | "recovery";
}

export function validProject(project: string): boolean {
  return /^[a-z]{20}$/.test(project);
}

export function validPublicKey(key: string): boolean {
  return /^sb_publishable_[A-Za-z0-9_-]{16,100}$/.test(key);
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

export function parseWorkspaceInvite(raw: string): WorkspaceInvite {
  const url = new URL(raw.trim());
  if (
    url.protocol !== "opendram:" ||
    url.host !== "workspace" ||
    url.pathname !== "/join" ||
    url.username ||
    url.password ||
    url.search
  )
    throw new Error("Invalid Open Dram workspace link");
  const fields = new URLSearchParams(url.hash.slice(1));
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

export interface WorkspaceAiReview {
  changes: { name: string; before: string; after: string }[];
}
