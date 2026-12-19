import type postgres from "postgres";
import { timingSafeEqual } from "node:crypto";

export type Sql = postgres.TransactionSql;
export type Role = "owner" | "compliance" | "operator";

export interface WorkspaceRow {
  id: string;
  name: string;
  seat_limit: number;
  revision: string;
  initialized: boolean;
}

export class RequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function fail(status: number, code: string): never {
  throw new RequestError(status, code);
}

export function role(value: unknown): Role {
  if (value === "owner" || value === "compliance" || value === "operator")
    return value;
  fail(400, "INVALID_ROLE");
}

export function email(value: unknown): string {
  const address = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254)
    fail(400, "INVALID_EMAIL");
  return address;
}

export function uuid(value: unknown): string {
  if (
    typeof value !== "string" ||
    !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
  )
    fail(400, "INVALID_ID");
  return value;
}

export function seatLimit(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 2147483647
  )
    fail(400, "INVALID_SEAT_LIMIT");
  return value;
}

export function equalsSecret(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  return left.byteLength === right.byteLength && timingSafeEqual(left, right);
}

export async function digest(secret: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(secret),
  );
  return hex(new Uint8Array(bytes));
}

function hex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export async function audit(
  sql: Sql,
  action: string,
  actor: string | null,
  target: string | null,
) {
  await sql`insert into opendram.activity (action, actor, target) values (${action}, ${actor}, ${target})`;
}

export async function lockWorkspace(sql: Sql, readOnly = false) {
  const [workspace] = await sql<
    WorkspaceRow[]
  >`select id, name, seat_limit, revision::text, initialized from opendram.workspace ${readOnly ? sql`for share` : sql`for update`}`;
  if (!workspace) fail(409, "WORKSPACE_SETUP_REQUIRED");
  return workspace;
}

export async function occupancy(sql: Sql) {
  const [result] = await sql`select (
    (select count(*) from opendram.members where active)
    + (select count(*) from opendram.invites where resolved_at is null and expires_at > now())
  )::integer as occupied`;
  return result!.occupied as number;
}

export type Member = { user_id: string; email: string; role: Role };

export async function respond(
  request: Request,
  handler: (body: Record<string, unknown>) => Promise<unknown>,
) {
  try {
    if (request.method !== "POST") fail(405, "METHOD_NOT_ALLOWED");
    const body = await request.json().catch(() => fail(400, "INVALID_REQUEST"));
    if (!body || typeof body !== "object" || Array.isArray(body))
      fail(400, "INVALID_REQUEST");
    return Response.json(
      { ok: true, data: await handler(body) },
      {
        headers: { "cache-control": "no-store" },
      },
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export function errorResponse(error: unknown) {
  const status = error instanceof RequestError ? error.status : 500;
  const code = error instanceof RequestError ? error.code : "WORKSPACE_ERROR";
  if (status === 409 || status >= 500)
    console.warn("Workspace request failed", { status, code });
  return Response.json(
    { ok: false, code },
    {
      status,
      headers: { "cache-control": "no-store" },
    },
  );
}
