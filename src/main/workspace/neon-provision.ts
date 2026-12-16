import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";
import { strToU8, zipSync } from "fflate/browser";
import workspaceFunction from "../../../neon/workspace.ts?neon-function";
import neonSchema from "../../../neon/schema.sql?raw";
import baseline from "../../../supabase/migrations/202611090001_workspace.sql?raw";
import {
  joinLink,
  neonBucket,
  neonFunction,
  neonOrigin,
  type WorkspaceSetupInput,
} from "../../shared/workspace.ts";
import { jsonRequest, post, WorkspaceError } from "./http.ts";

const runtimeRole = "opendram_runtime";
const migrateLock = "5710290716639402";
type Mode = "create" | "upgrade" | "recover";
type Preview = {
  project: string;
  branch: string;
  region: string;
  database: string;
};
type Deployment = { id: string | number; status: string };
type FunctionInfo = {
  invocation_url: string;
  current_deployment?: Deployment;
  active_deployment?: Deployment;
};

function migrationChunk(start: string, end: string) {
  const from = baseline.indexOf(start);
  const to = baseline.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error("Missing shared workspace schema");
  return baseline.slice(from, to);
}

const sharedSchema = [
  migrationChunk(
    "create table opendram.workspace",
    "alter table opendram.workspace",
  ),
  migrationChunk(
    "create table opendram.evidence",
    "alter table opendram.evidence",
  ),
  migrationChunk(
    "create table opendram.imports",
    "alter table opendram.imports enable",
  ),
].join("\n");

const secret = () => randomBytes(32).toString("hex");

function databaseUri(raw: string, database: string, owner: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "postgresql:" ||
    (url.port && url.port !== "5432") ||
    !/^ep-[a-z0-9.-]+\.(?:aws|azure)\.neon\.tech$/.test(url.hostname) ||
    decodeURIComponent(url.pathname.slice(1)) !== database ||
    decodeURIComponent(url.username) !== owner ||
    !url.password ||
    url.hash
  )
    throw new WorkspaceError("NEON_DATABASE_UNAVAILABLE", 502);
  // Trust the hostname and TLS certificate even if the API URI specifies sslmode=require.
  url.search = "?sslmode=verify-full";
  return url;
}

async function prepareDatabase(
  sql: postgres.Sql,
  mode: Mode,
  name: string,
  seatLimit: number,
  existingFunction: boolean,
) {
  return sql.begin(async (tx) => {
    const [installed] =
      await tx`select to_regclass('opendram_install.settings') is not null as installed`;
    if (!installed?.installed) {
      if (existingFunction)
        throw new WorkspaceError("NEON_PROJECT_IN_USE", 409);
      if (mode !== "create")
        throw new WorkspaceError("WORKSPACE_SETUP_REQUIRED", 409);
      const [occupied] = await tx`select exists (
        select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind in ('r', 'p', 'm', 'v', 'f')
      ) or exists (
        select 1 from pg_namespace where nspname in ('opendram', 'opendram_auth', 'opendram_install')
      ) or exists (select 1 from pg_roles where rolname = ${runtimeRole}) as occupied`;
      if (occupied?.occupied)
        throw new WorkspaceError("NEON_PROJECT_IN_USE", 409);

      const runtimePassword = secret();
      await tx.unsafe(
        `create role ${runtimeRole} login password '${runtimePassword}'`,
      );
      await tx`create schema opendram`;
      await tx`revoke all on schema opendram from public`;
      await tx.unsafe(sharedSchema);
      await tx.unsafe(neonSchema);
      await tx.unsafe(`grant usage on schema opendram, opendram_auth to ${runtimeRole};
        grant select, insert, update, delete on all tables in schema opendram, opendram_auth to ${runtimeRole};
        grant usage on all sequences in schema opendram to ${runtimeRole};`);
      await tx.unsafe(`create schema opendram_install;
        revoke all on schema opendram_install from public;
        create table opendram_install.settings (
          singleton boolean primary key default true check (singleton),
          version integer not null,
          deployment_started boolean not null default false,
          runtime_password text not null,
          auth_secret text not null,
          encryption_key text not null
        );`);
      await tx`insert into opendram_install.settings (version, runtime_password, auth_secret, encryption_key)
        values (1, ${runtimePassword}, ${secret()}, ${secret()})`;
      await tx`insert into opendram.workspace (name, seat_limit) values (${name}, ${seatLimit})`;
    }
    const [settings] = await tx<
      {
        version: number;
        deployment_started: boolean;
        runtime_password: string;
        auth_secret: string;
        encryption_key: string;
      }[]
    >`select version, deployment_started, runtime_password, auth_secret, encryption_key from opendram_install.settings`;
    const [workspace] = await tx<
      { id: string; initialized: boolean }[]
    >`select id, initialized from opendram.workspace`;
    if (!settings || !workspace || settings.version !== 1)
      throw new WorkspaceError("NEON_UNSUPPORTED_SCHEMA", 409);
    if (mode === "create" && workspace.initialized)
      throw new WorkspaceError("NEON_WORKSPACE_EXISTS", 409);
    return { settings, workspace };
  });
}

async function issueOwnerLink(
  sql: postgres.Sql,
  mode: "create" | "recover",
  address: string,
) {
  return sql.begin(async (tx) => {
    const [workspace] =
      await tx`select id, initialized from opendram.workspace for update`;
    if (!workspace) throw new WorkspaceError("WORKSPACE_SETUP_REQUIRED", 409);
    if (mode === "create" && workspace.initialized)
      throw new WorkspaceError("NEON_WORKSPACE_EXISTS", 409);
    const token = secret();
    const digest = Buffer.from(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
    ).toString("hex");
    if (!workspace.initialized) {
      const id = randomUUID();
      await tx`update opendram.invites set resolved_at = now() where resolved_at is null`;
      await tx`insert into opendram.invites (id, user_id, email, role, claim_digest, expires_at)
        values (${id}, ${randomUUID()}, ${address}, 'owner', ${digest}, now() + interval '1 hour')`;
      return { id, token, type: "invite" as const };
    }
    const [owner] =
      await tx`select user_id from opendram.members where active and role = 'owner' and email = ${address}`;
    if (!owner) throw new WorkspaceError("MEMBER_NOT_FOUND", 404);
    await tx`insert into opendram.recoveries (user_id, token_digest, expires_at)
      values (${owner.user_id}, ${digest}, now() + interval '1 hour')
      on conflict (user_id) do update set token_digest = excluded.token_digest, expires_at = excluded.expires_at`;
    await tx`insert into opendram.activity (action, target) values ('member.recovery_issued', ${owner.user_id})`;
    return { id: owner.user_id as string, token, type: "recovery" as const };
  });
}

export async function provisionNeon(
  input: WorkspaceSetupInput,
  mode: Mode,
  confirm: (preview: Preview) => Promise<boolean>,
): Promise<string | null> {
  if (
    !/^[a-z0-9-]{1,60}$/.test(input.project) ||
    !/^[\w.-]{16,250}$/.test(input.token)
  )
    throw new WorkspaceError("INVALID_SETUP_CREDENTIALS", 400);
  const address =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (
    mode !== "upgrade" &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254)
  )
    throw new WorkspaceError("INVALID_EMAIL", 400);
  if (
    mode === "create" &&
    (!name ||
      name.length > 120 ||
      !Number.isInteger(input.seatLimit) ||
      input.seatLimit < 1 ||
      input.seatLimit > 2147483647)
  )
    throw new WorkspaceError("INVALID_WORKSPACE_SETTINGS", 400);
  const manage = <T>(
    path: string,
    options: RequestInit = {},
    code = "NEON_SETUP_FAILED",
  ) =>
    jsonRequest<T>(
      `https://console.neon.tech/api/v2/projects/${input.project}${path}`,
      {
        ...options,
        headers: { ...options.headers, authorization: `Bearer ${input.token}` },
      },
      code,
    );
  const project = (
    await manage<{
      project: {
        id: string;
        name: string;
        region_id: string;
        default_branch_id?: string;
      };
    }>("")
  ).project;
  if (project.id !== input.project)
    throw new WorkspaceError("INVALID_SETUP_CREDENTIALS", 400);
  const { branches } = await manage<{
    branches: { id: string; name: string; default: boolean }[];
  }>("/branches");
  const branch =
    branches.find((item) => item.id === project.default_branch_id) ??
    branches.find((item) => item.default);
  if (!branch || !/^br-[a-z0-9-]+$/.test(branch.id))
    throw new WorkspaceError("NEON_DATABASE_UNAVAILABLE", 409);
  const root = `/branches/${branch.id}`;
  const databases = (
    await manage<{ databases: { name: string; owner_name: string }[] }>(
      `${root}/databases`,
    )
  ).databases;
  if (databases.length > 1)
    throw new WorkspaceError("NEON_PROJECT_IN_USE", 409);
  const selected = databases[0];
  if (!selected) throw new WorkspaceError("NEON_DATABASE_UNAVAILABLE", 409);
  const storage = await manage<{ enabled: boolean; s3_endpoint: string }>(
    `${root}/storage`,
    {},
    "NEON_STORAGE_UNAVAILABLE",
  );
  if (!storage.enabled)
    throw new WorkspaceError("NEON_STORAGE_UNAVAILABLE", 409);
  const endpoint = new URL(storage.s3_endpoint);
  const expectedStorageHost = new RegExp(
    `^${branch.id}\\.storage\\.c-[0-9]+\\.[a-z0-9-]+\\.aws\\.neon\\.tech$`,
  );
  if (
    endpoint.protocol !== "https:" ||
    endpoint.port ||
    endpoint.username ||
    endpoint.password ||
    endpoint.pathname !== "/" ||
    endpoint.search ||
    endpoint.hash ||
    !expectedStorageHost.test(endpoint.hostname)
  )
    throw new WorkspaceError("NEON_STORAGE_UNAVAILABLE", 502);
  const suffix = endpoint.hostname.slice(branch.id.length + ".storage".length);
  const origin = neonOrigin(
    `https://${branch.id}-${neonFunction}.compute${suffix}`,
  );
  if (input.origin && neonOrigin(input.origin) !== origin)
    throw new WorkspaceError("NEON_INVALID_ORIGIN", 400);
  if (
    !(await confirm({
      project: project.name,
      branch: branch.name,
      database: selected.name,
      region: project.region_id,
    }))
  )
    throw new WorkspaceError("NEON_SETUP_CANCELLED", 400);

  const query = new URLSearchParams({
    branch_id: branch.id,
    role_name: selected.owner_name,
    database_name: selected.name,
    pooled: "false",
  });
  const { uri } = await manage<{ uri: string }>(
    `/connection_uri?${query}`,
    {},
    "NEON_DATABASE_UNAVAILABLE",
  );
  const adminUri = databaseUri(uri, selected.name, selected.owner_name);
  const sql = postgres(adminUri.href, {
    max: 1,
    prepare: false,
    connect_timeout: 15,
    idle_timeout: 0,
    onnotice: () => {},
    ssl: { rejectUnauthorized: true },
  });
  try {
    await sql`set lock_timeout = '15s'`;
    // Hold a session lock on the single admin connection while the migration,
    // resumable deployment and owner issuance each commit independently.
    await sql`select pg_advisory_lock(${migrateLock}::bigint)`;
    const bucketPath = `${root}/buckets`;
    const { buckets } = await manage<{
      buckets: { name: string; access_level: string }[];
    }>(bucketPath, {}, "NEON_STORAGE_UNAVAILABLE");
    const bucket = buckets.find((item) => item.name === neonBucket);
    if (bucket && bucket.access_level !== "private")
      throw new WorkspaceError("NEON_BUCKET_NOT_PRIVATE", 409);

    const functionPath = `${root}/functions/${neonFunction}`;
    const getFunction = () =>
      manage<{ function: FunctionInfo }>(
        functionPath,
        {},
        "FUNCTION_DEPLOY_FAILED",
      ).then((result) => result.function);
    const existing = await getFunction().catch((error: unknown) => {
      if (error instanceof WorkspaceError && error.status === 404) return null;
      throw error;
    });
    const { workspace, settings } = await prepareDatabase(
      sql,
      mode,
      name,
      input.seatLimit,
      Boolean(existing),
    );
    if (existing && !settings.deployment_started)
      throw new WorkspaceError("NEON_PROJECT_IN_USE", 409);
    if (!bucket)
      await manage(
        bucketPath,
        post({ name: neonBucket, access_level: "private" }),
        "NEON_STORAGE_UNAVAILABLE",
      );

    const verify = async () => {
      const probe = await jsonRequest<{
        data: { id: string; protocol: number };
      }>(
        origin,
        {
          ...post({ action: "setup.verify" }),
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${settings.auth_secret}`,
          },
        },
        "NEON_FUNCTION_UNAVAILABLE",
      );
      if (probe.data?.id !== workspace.id || probe.data.protocol !== 1)
        throw new WorkspaceError("NEON_FUNCTION_UNAVAILABLE", 502);
    };

    const waitForDeployment = async (id: Deployment["id"]) => {
      const deadline = Date.now() + 150_000;
      while (Date.now() < deadline) {
        const state = await getFunction();
        if (
          state.current_deployment?.id === id &&
          state.current_deployment?.status === "failed"
        )
          throw new WorkspaceError("FUNCTION_DEPLOY_FAILED", 502);
        if (
          state.active_deployment?.id === id &&
          state.active_deployment?.status === "completed" &&
          neonOrigin(state.invocation_url) === origin
        )
          return;
        await delay(2000);
      }
      throw new WorkspaceError("NEON_FUNCTION_UNAVAILABLE", 503);
    };

    const pending = existing?.current_deployment;
    if (
      pending &&
      (pending.status === "pending" || pending.status === "building")
    )
      await waitForDeployment(pending.id);
    const active =
      pending?.status === "pending" || pending?.status === "building"
        ? await getFunction()
        : existing;
    const current =
      active?.active_deployment?.status === "completed" &&
      neonOrigin(active.invocation_url) === origin &&
      (await verify().then(
        () => true,
        () => false,
      ));
    if (mode === "upgrade" || !current) {
      // Mark the slug before sending the deployment so an interrupted request can be resumed.
      await sql`update opendram_install.settings set deployment_started = true`;
      const runtimeUri = new URL(adminUri);
      runtimeUri.username = runtimeRole;
      runtimeUri.password = settings.runtime_password;
      const body = new FormData();
      const bundle = zipSync({ "index.mjs": strToU8(workspaceFunction) });
      body.set(
        "zip",
        new Blob([new Uint8Array(bundle)], { type: "application/zip" }),
        "workspace.zip",
      );
      body.set("runtime", "nodejs24");
      body.set(
        "environment",
        JSON.stringify({
          OPENDRAM_DATABASE_URL: runtimeUri.href,
          // Override the automatically injected database URL with the restricted role as well.
          DATABASE_URL: runtimeUri.href,
          DATABASE_URL_UNPOOLED: runtimeUri.href,
          OPENDRAM_BRANCH_ID: branch.id,
          OPENDRAM_ORIGIN: origin,
          OPENDRAM_AUTH_SECRET: settings.auth_secret,
          OPENDRAM_ENCRYPTION_KEY: settings.encryption_key,
        }),
      );
      const { deployment } = await manage<{ deployment: Deployment }>(
        `${functionPath}/deployments`,
        { method: "POST", body },
        "FUNCTION_DEPLOY_FAILED",
      );
      await waitForDeployment(deployment.id);
    }
    await verify();
    if (mode === "upgrade") return null;
    const owner = await issueOwnerLink(sql, mode, address);
    return joinLink({
      ...owner,
      provider: "neon",
      origin,
      project: input.project,
      publishableKey: "",
      workspaceId: workspace.id,
      claim: "",
    });
  } catch (error) {
    if (error instanceof WorkspaceError) throw error;
    // Database errors can contain the role password or URI. Send only the public code.
    throw new WorkspaceError("NEON_SETUP_FAILED", 502);
  } finally {
    await sql.end({ timeout: 3 }).catch(() => {});
  }
}
