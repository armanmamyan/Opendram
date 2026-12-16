import { randomBytes, randomUUID } from "node:crypto";
import postgres from "postgres";
import { Pool } from "pg";
import { betterAuth } from "better-auth";
import { hashPassword } from "better-auth/crypto";
import { bearer } from "better-auth/plugins/bearer";
import {
  audit,
  digest,
  email,
  equalsSecret,
  fail,
  lockWorkspace,
  uuid,
  type Member,
  type Role,
  type Sql,
} from "../supabase/functions/common.ts";
import { initializeLedger } from "../supabase/functions/ledger.ts";

const connectionString = process.env.OPENDRAM_DATABASE_URL!;
export const db = postgres(connectionString, {
  max: 2,
  prepare: false,
  connect_timeout: 10,
  idle_timeout: 15,
});

const auth = betterAuth({
  database: new Pool({
    connectionString,
    options: "-c search_path=opendram_auth,pg_catalog",
    max: 2,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 15_000,
  }),
  baseURL: process.env.OPENDRAM_ORIGIN!,
  secret: process.env.OPENDRAM_AUTH_SECRET!,
  logger: { disabled: true },
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: 12,
    maxPasswordLength: 72,
  },
  session: { expiresIn: 7 * 86400, disableSessionRefresh: true },
  advanced: { database: { generateId: randomUUID } },
  plugins: [bearer({ requireSignature: true })],
});

function passwordInput(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length < 12 ||
    Buffer.byteLength(value) > 72
  )
    fail(400, "INVALID_PASSWORD");
  return value;
}

export function opaqueToken() {
  return randomBytes(32).toString("hex");
}

async function throttle(key: string, limit: number) {
  // Commit failures as well as successes, and bound the number of rows callers can create.
  const throttled = await db.begin(async (sql) => {
    await sql`delete from opendram.auth_attempts where window_at < now() - interval '5 minutes'`;
    for (const [id, max] of [
      ["all", 180],
      [key, limit],
    ] as const) {
      const [row] =
        await sql`insert into opendram.auth_attempts as t (key, window_at, attempts)
        values (${id}, now(), 1) on conflict (key) do update set attempts = t.attempts + 1 returning attempts`;
      if (row!.attempts > max) return true;
    }
    return false;
  });
  if (throttled) fail(429, "WORKSPACE_AUTH_RATE_LIMIT");
}

async function login(address: string, password: string) {
  const response = await auth.api.signInEmail({
    body: { email: address, password, rememberMe: true },
    asResponse: true,
  });
  const token = response.headers.get("set-auth-token");
  if (!response.ok || !token) {
    if (response.status >= 500) fail(503, "AUTH_UNAVAILABLE");
    fail(401, "WORKSPACE_AUTH_FAILED");
  }
  return {
    access_token: token,
    refresh_token: "",
    expires_at: Math.floor(Date.now() / 1000) + 7 * 86400,
  };
}

export async function signIn(body: Record<string, unknown>) {
  const address = email(body.email);
  const password = passwordInput(body.password);
  await throttle(`login:${address}`, 12);
  return db.begin(async (sql) => {
    await lockWorkspace(sql);
    const [member] =
      await sql`select 1 from opendram.members where email = ${address} and active`;
    if (!member) fail(401, "WORKSPACE_AUTH_FAILED");
    return login(address, password);
  });
}

export async function session(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  if (!/^Bearer [A-Za-z0-9.%_+/=-]{32,256}$/.test(authorization))
    fail(401, "SIGN_IN_REQUIRED");
  const headers = new Headers({ authorization });
  const current = await auth.api.getSession({ headers });
  if (!current) fail(401, "SIGN_IN_REQUIRED");
  return {
    id: uuid(current.user.id),
    sessionId: uuid(current.session.id),
    headers,
  };
}

export async function getMember(
  sql: Sql,
  user: Awaited<ReturnType<typeof session>>,
) {
  const [member] = await sql<Member[]>`select m.user_id, m.email, m.role
    from opendram.members m join opendram_auth.session s on s."userId" = m.user_id::text
    where m.user_id = ${user.id} and m.active and s.id = ${user.sessionId}
    and s."expiresAt" > now()`;
  if (!member) fail(403, "MEMBERSHIP_REQUIRED");
  return member;
}

export async function revokeSessions(sql: Sql, id: string) {
  await sql`delete from opendram_auth.session where "userId" = ${id}`;
  await sql`delete from opendram.recoveries where user_id = ${id}`;
}

export async function signOut(request: Request) {
  const current = await session(request);
  await auth.api.signOut({ headers: current.headers });
  return null;
}

export async function invite(
  sql: Sql,
  address: string,
  targetRole: Role,
  actor: string,
) {
  await sql`update opendram.invites set resolved_at = now() where resolved_at is null and expires_at <= now()`;
  const [pending] =
    await sql`select 1 from opendram.invites where email = ${address} and resolved_at is null`;
  if (pending) fail(409, "INVITE_PENDING");
  const [member] =
    await sql`select user_id, active from opendram.members where email = ${address}`;
  if (member?.active) fail(409, "MEMBER_EXISTS");
  const id = randomUUID();
  const token = opaqueToken();
  const userId = member?.user_id ?? randomUUID();
  await sql`insert into opendram.invites (id, user_id, email, role, claim_digest, expires_at, created_by)
    values (${id}, ${userId}, ${address}, ${targetRole}, ${await digest(token)}, now() + interval '1 hour', ${actor})`;
  await audit(sql, "member.invited", actor, userId);
  return { id, token, type: "invite" };
}

export async function recover(
  sql: Sql,
  target: { user_id: string },
  actor: string,
) {
  const token = opaqueToken();
  await sql`insert into opendram.recoveries (user_id, token_digest, expires_at)
    values (${target.user_id}, ${await digest(token)}, now() + interval '1 hour')
    on conflict (user_id) do update set token_digest = excluded.token_digest, expires_at = excluded.expires_at`;
  await audit(sql, "member.recovery_issued", actor, target.user_id);
  return { id: target.user_id, token, type: "recovery" };
}

export async function accept(body: Record<string, unknown>) {
  const id = uuid(body.id);
  const workspaceId = uuid(body.workspaceId);
  const type = body.type;
  const token = body.token;
  if (
    (type !== "invite" && type !== "recovery") ||
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/.test(token)
  )
    fail(403, "INVITE_INVALID");
  const password = passwordInput(body.password);
  await throttle(`claim:${id}`, 15);
  const tokenDigest = await digest(token);
  const address = await db.begin(async (sql) => {
    const workspace = await lockWorkspace(sql);
    if (workspace.id !== workspaceId) fail(403, "INVITE_INVALID");
    if (type === "recovery") {
      const [pending] =
        await sql`select r.token_digest, m.email from opendram.recoveries r
        join opendram.members m using (user_id) where r.user_id = ${id} and r.expires_at > now() and m.active`;
      if (!pending || !equalsSecret(tokenDigest, pending.token_digest))
        fail(403, "INVITE_INVALID");
      const [credential] =
        await sql`update opendram_auth.account set password = ${await hashPassword(password)}, "updatedAt" = now()
        where "userId" = ${id} and "providerId" = 'credential' returning id`;
      if (!credential) fail(403, "INVITE_INVALID");
      await revokeSessions(sql, id);
      await audit(sql, "member.recovered", id, id);
      return pending.email as string;
    }
    const [pending] = await sql`select * from opendram.invites
      where id = ${id} and resolved_at is null and expires_at > now()`;
    if (!pending || !equalsSecret(tokenDigest, pending.claim_digest))
      fail(403, "INVITE_INVALID");
    const userId = pending.user_id as string;
    await sql`insert into opendram_auth."user" (id, name, email)
      values (${userId}, ${pending.email}, ${pending.email}) on conflict (id) do nothing`;
    await sql`insert into opendram_auth.account (id, "accountId", "providerId", "userId", password)
      values (${randomUUID()}, ${userId}, 'credential', ${userId}, ${await hashPassword(password)})
      on conflict ("userId", "providerId") do update set password = excluded.password, "updatedAt" = now()`;
    await revokeSessions(sql, userId);
    await sql`insert into opendram.members (user_id, email, role) values (${userId}, ${pending.email}, ${pending.role})
      on conflict (user_id) do update set active = true, role = excluded.role`;
    await sql`update opendram.invites set resolved_at = now() where id = ${id}`;
    await audit(sql, "member.joined", userId, userId);
    if (!workspace.initialized && pending.role === "owner")
      await initializeLedger(sql, userId, workspace.name);
    return pending.email as string;
  });
  return db.begin(async (sql) => {
    await lockWorkspace(sql);
    const [member] =
      await sql`select 1 from opendram.members where email = ${address} and active`;
    if (!member) fail(403, "MEMBERSHIP_REQUIRED");
    return login(address, password);
  });
}
