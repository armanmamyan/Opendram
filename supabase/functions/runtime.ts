import postgres from "npm:postgres@3.4.7";
import { randomBytes } from "node:crypto";
import {
  audit,
  digest,
  fail,
  respond,
  uuid,
  type Role,
  type Sql,
} from "./common.ts";
export * from "./common.ts";

const origin = Deno.env.get("SUPABASE_URL")!;
const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
const defaultKey = keys
  ? (JSON.parse(keys) as { default?: string }).default
  : undefined;
const secret = defaultKey ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!secret) throw new Error("Missing Supabase project secret");
const serviceHeaders: Record<string, string> = { apikey: secret };
if (!secret.startsWith("sb_secret_"))
  serviceHeaders.authorization = `Bearer ${secret}`;
const db = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  max: 1,
  prepare: false,
  connect_timeout: 5,
  idle_timeout: 20,
});

export async function authUser(
  request: Request,
): Promise<{ id: string; session: string }> {
  const auth = request.headers.get("authorization") ?? "";
  if (!/^Bearer [\w.-]+$/.test(auth)) fail(401, "SIGN_IN_REQUIRED");
  const response = await fetch(`${origin}/auth/v1/user`, {
    headers: { ...serviceHeaders, authorization: auth },
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 401 || response.status === 403)
    fail(401, "SIGN_IN_REQUIRED");
  if (!response.ok) fail(503, "AUTH_UNAVAILABLE");
  const user = await response.json();
  // Supabase Auth already validated this exact token.
  const payload = auth.split(".")[1]!.replaceAll("-", "+").replaceAll("_", "/");
  const { session_id } = JSON.parse(atob(payload));
  return { id: uuid(user.id), session: uuid(session_id) };
}

async function admin(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${origin}/auth/v1/admin/${path}`, {
    method: "POST",
    headers: {
      ...serviceHeaders,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) fail(502, "AUTH_ADMIN_FAILED");
  return await response.json();
}

export async function generateLink(
  address: string,
  type: "invite" | "magiclink" | "recovery",
) {
  const data = await admin("generate_link", { type, email: address });
  if (typeof data.hashed_token !== "string") fail(502, "AUTH_ADMIN_FAILED");
  return { userId: uuid(data.id), token: data.hashed_token, type };
}

export async function invite(
  sql: Sql,
  address: string,
  targetRole: Role,
  actor: string | null,
) {
  await sql`update opendram.invites set resolved_at = now()
    where resolved_at is null and expires_at <= now()`;
  const [pending] = await sql`select id from opendram.invites
    where email = ${address} and resolved_at is null`;
  if (pending) fail(409, "INVITE_PENDING");
  const [member] =
    await sql`select active from opendram.members where email = ${address}`;
  if (member?.active) fail(409, "MEMBER_EXISTS");
  const [existing] =
    await sql`select email_confirmed_at from auth.users where lower(email) = ${address}`;
  const link = await generateLink(
    address,
    existing?.email_confirmed_at ? "magiclink" : "invite",
  );
  const id = crypto.randomUUID();
  const claim = randomBytes(32).toString("hex");
  await sql`insert into opendram.invites (id, user_id, email, role, claim_digest, expires_at, created_by)
    values (${id}, ${link.userId}, ${address}, ${targetRole}, ${await digest(claim)}, now() + interval '1 hour', ${actor})`;
  await audit(sql, "member.invited", actor, link.userId);
  return { id, claim, token: link.token, type: link.type };
}

export async function getMember(
  sql: Sql,
  user: { id: string; session: string },
) {
  const [member] = await sql`select m.user_id, m.email, m.role
    from opendram.members m join auth.sessions s on s.user_id = m.user_id
    where m.user_id = ${user.id} and m.active and s.id = ${user.session}
    and (m.session_after is null or s.created_at >= m.session_after)`;
  if (!member) fail(403, "MEMBERSHIP_REQUIRED");
  return member as { user_id: string; email: string; role: Role };
}

export function serve(
  handler: (
    request: Request,
    body: Record<string, unknown>,
  ) => Promise<unknown>,
) {
  Deno.serve((request) => respond(request, (body) => handler(request, body)));
}

export { db, origin, serviceHeaders };
