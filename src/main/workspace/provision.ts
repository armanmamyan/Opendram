import { randomBytes } from "node:crypto";
import {
  migrations,
  setupFunction,
  workspaceFunction,
} from "./provision-assets.ts";
import {
  joinLink,
  resetRedirect,
  validProject,
  validPublicKey,
  validScopedPat,
  workspaceApi,
  workspaceOrigin,
  workspaceSetupApi,
  type WorkspaceInvite,
  type WorkspaceSetupInput,
} from "../../shared/workspace.ts";
import { jsonRequest, post, WorkspaceError } from "./http.ts";

const bootstrapNames = ["OPENDRAM_BOOTSTRAP", "OPENDRAM_BOOTSTRAP_EXPIRES"];
type Mode = "create" | "upgrade" | "recover";

/** Calls the Supabase Management API for one project with the owner's PAT. */
function management(input: Pick<WorkspaceSetupInput, "project" | "token">) {
  const base = `https://api.supabase.com/v1/projects/${input.project}`;
  return async <T>(endpoint: string, init: RequestInit, code: string) => {
    try {
      return await jsonRequest<T>(
        `${base}${endpoint}`,
        {
          ...init,
          headers: { ...init.headers, authorization: `Bearer ${input.token}` },
        },
        code,
        180_000,
      );
    } catch (error) {
      if (error instanceof WorkspaceError) {
        if (error.status === 401) throw new WorkspaceError("PAT_REJECTED", 401);
        if (error.status === 403)
          throw new WorkspaceError("PAT_PERMISSION_DENIED", 403);
      }
      throw error;
    }
  };
}

/** What a password reset email carries. Supabase's own default is the link. */
const resetEmail = {
  code: {
    mailer_subjects_recovery: "Reset your Open Dram password",
    mailer_templates_recovery_content: [
      "<h2>Reset your Open Dram password</h2>",
      "<p>Enter this code in Open Dram to reset your workspace password.</p>",
      '<p style="font-size:28px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>',
      "<p>This code expires in one hour. Never share it with anyone.</p>",
      "<p>If you didn’t request a reset, you can ignore this email.</p>",
    ].join(""),
  },
  link: {
    mailer_subjects_recovery: "Reset Your Password",
    mailer_templates_recovery_content: [
      "<h2>Reset Password</h2>",
      "<p>Follow this link to reset the password for your user:</p>",
      '<p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>',
    ].join(""),
  },
};

type AuthConfig = {
  smtp_host?: string | null;
  mailer_templates_recovery_content?: string | null;
};

/**
 * Chooses whether reset emails carry a code or a link. Codes need the
 * project's own SMTP: Supabase's built-in mailer keeps its stock templates
 * on new free projects, so the change is read back before it is trusted.
 */
export async function setResetEmail(
  input: Pick<WorkspaceSetupInput, "project" | "token">,
  mode: "code" | "link",
): Promise<void> {
  if (!validProject(input.project) || (mode !== "code" && mode !== "link"))
    throw new WorkspaceError("INVALID_REQUEST", 400);
  if (!validScopedPat(input.token))
    throw new WorkspaceError("INVALID_SCOPED_PAT", 400);
  const manage = management(input);
  const read = () =>
    manage<AuthConfig>("/config/auth", { method: "GET" }, "AUTH_CONFIG_FAILED");
  if (mode === "code" && !(await read())?.smtp_host)
    throw new WorkspaceError("RESET_CODES_NEED_SMTP", 409);
  await manage(
    "/config/auth",
    { ...post(resetEmail[mode]), method: "PATCH" },
    "AUTH_CONFIG_FAILED",
  );
  if (
    mode === "code" &&
    !(await read())?.mailer_templates_recovery_content?.includes("{{ .Token }}")
  )
    throw new WorkspaceError("RESET_CODES_UNAVAILABLE", 409);
}

export async function provision(
  input: WorkspaceSetupInput,
  mode: Mode,
): Promise<string | null> {
  const origin = workspaceOrigin(input.project);
  if (!validPublicKey(input.publishableKey))
    throw new WorkspaceError("INVALID_PROJECT_KEY", 400);
  if (!validScopedPat(input.token))
    throw new WorkspaceError("INVALID_SCOPED_PAT", 400);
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
  const manage = management(input);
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
  try {
    await jsonRequest(
      `${origin}/auth/v1/settings`,
      { headers: { apikey: input.publishableKey } },
      "WORKSPACE_UNREACHABLE",
    );
  } catch (error) {
    if (
      error instanceof WorkspaceError &&
      (error.status === 401 || error.status === 403)
    )
      throw new WorkspaceError("INVALID_PROJECT_KEY", error.status);
    throw error;
  }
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
      ...post({
        disable_signup: true,
        // Reset, owner recovery and invitation links all last one hour.
        mailer_otp_exp: 3600,
        // Lets the reset email's link open the app.
        uri_allow_list: resetRedirect,
      }),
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
    // Only Open Dram's bootstrap secret expires after five minutes, even if cleanup fails.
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
