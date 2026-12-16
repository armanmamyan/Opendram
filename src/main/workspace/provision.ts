import { randomBytes } from "node:crypto";
import setupFunction from "../../../supabase/functions/setup.ts?supabase-function";
import workspaceFunction from "../../../supabase/functions/workspace.ts?supabase-function";
import {
  joinLink,
  validPublicKey,
  workspaceApi,
  workspaceOrigin,
  workspaceSetupApi,
  type WorkspaceInvite,
  type WorkspaceSetupInput,
} from "../../shared/workspace.ts";
import { jsonRequest, post, WorkspaceError } from "./http.ts";

const migrations = Object.entries(
  import.meta.glob<string>("../../../supabase/migrations/*.sql", {
    eager: true,
    query: "?raw",
    import: "default",
  }),
)
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([file, query]) => ({
    name: file
      .split("/")
      .at(-1)!
      .replace(/\.sql$/, ""),
    query,
  }));
const bootstrapNames = ["OPENDRAM_BOOTSTRAP", "OPENDRAM_BOOTSTRAP_EXPIRES"];
type Mode = "create" | "upgrade" | "recover";

export async function provision(
  input: WorkspaceSetupInput,
  mode: Mode,
): Promise<string | null> {
  const origin = workspaceOrigin(input.project);
  if (
    !validPublicKey(input.publishableKey) ||
    !/^sbp_[\w-]+$/.test(input.token)
  )
    throw new WorkspaceError("INVALID_SETUP_CREDENTIALS", 400);
  if (mode !== "upgrade" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email))
    throw new WorkspaceError("INVALID_EMAIL", 400);
  if (
    mode === "create" &&
    (!input.name?.trim() ||
      input.name.length > 120 ||
      !Number.isInteger(input.seatLimit) ||
      input.seatLimit < 1 ||
      input.seatLimit > 2147483647)
  )
    throw new WorkspaceError("INVALID_WORKSPACE_SETTINGS", 400);
  const management = `https://api.supabase.com/v1/projects/${input.project}`;
  const manage = <T>(endpoint: string, init: RequestInit, code: string) =>
    jsonRequest<T>(
      `${management}${endpoint}`,
      {
        ...init,
        headers: { ...init.headers, authorization: `Bearer ${input.token}` },
      },
      code,
      180_000,
    );
  const deploy = (slug: string, source: string, verifyJwt: boolean) => {
    const body = new FormData();
    body.set(
      "metadata",
      JSON.stringify({
        entrypoint_path: "index.ts",
        name: slug,
        verify_jwt: verifyJwt,
      }),
    );
    body.append(
      "file",
      new Blob([source], { type: "application/typescript" }),
      "index.ts",
    );
    return manage(
      `/functions/deploy?slug=${slug}`,
      { method: "POST", body },
      "FUNCTION_DEPLOY_FAILED",
    );
  };
  // Verify that the supplied publishable key belongs to this exact project.
  await jsonRequest(
    `${origin}/auth/v1/settings`,
    {
      headers: { apikey: input.publishableKey },
    },
    "INVALID_PROJECT_KEY",
  );
  const history = await manage<{ name: string }[]>(
    "/database/migrations",
    { method: "GET" },
    "MIGRATION_CHECK_FAILED",
  );
  const applied = new Set(history.map(({ name }) => name));
  const installed = applied.has(migrations[0]!.name);
  if (mode !== "create" && !installed)
    throw new WorkspaceError("WORKSPACE_SETUP_REQUIRED", 409);
  if (!installed && history.length)
    throw new WorkspaceError("DEDICATED_PROJECT_REQUIRED", 409);
  for (const migration of migrations) {
    if (!applied.has(migration.name))
      await manage("/database/migrations", post(migration), "MIGRATION_FAILED");
  }
  await manage(
    "/config/auth",
    {
      ...post({ disable_signup: true, mailer_otp_exp: 3600 }),
      method: "PATCH",
    },
    "AUTH_CONFIG_FAILED",
  );
  await deploy(workspaceApi, workspaceFunction, true);
  if (mode === "upgrade") return null;

  const bootstrap = randomBytes(32).toString("hex");
  await manage(
    "/secrets",
    post([
      { name: bootstrapNames[0], value: bootstrap },
      { name: bootstrapNames[1], value: String(Date.now() + 300_000) },
    ]),
    "BOOTSTRAP_SECRET_FAILED",
  );
  try {
    await deploy(workspaceSetupApi, setupFunction, false);
    const request = post({
      action: mode,
      name: input.name,
      email: input.email,
      seatLimit: input.seatLimit,
    });
    const { data } = await jsonRequest<{
      data: Omit<WorkspaceInvite, "project" | "publishableKey">;
    }>(
      `${origin}/functions/v1/${workspaceSetupApi}`,
      {
        ...request,
        headers: {
          ...request.headers,
          apikey: input.publishableKey,
          "x-opendram-bootstrap": bootstrap,
        },
      },
      "BOOTSTRAP_FAILED",
    );
    return joinLink({
      ...data,
      project: input.project,
      publishableKey: input.publishableKey,
    });
  } finally {
    // The credential expires independently of cleanup, including on a network failure.
    await manage(
      "/secrets",
      { ...post(bootstrapNames), method: "DELETE" },
      "BOOTSTRAP_CLEANUP_FAILED",
    ).catch(() => {});
    await manage(
      `/functions/${workspaceSetupApi}`,
      { method: "DELETE" },
      "BOOTSTRAP_CLEANUP_FAILED",
    ).catch(() => {});
  }
}
