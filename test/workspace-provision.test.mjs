import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  parseWorkspaceInvite,
  workspaceApi,
  workspaceSetupApi,
} from "../src/shared/workspace.ts";

const migrations = [{ name: "initial", query: "select 1" }];
// Only the Vite asset loader is replaced. Exercise the real request code.
mock.module("../src/main/workspace/provision-assets.ts", {
  namedExports: {
    migrations,
    setupFunction: "setup",
    workspaceFunction: "workspace",
  },
});
const { provision, setResetEmail } =
  await import("../src/main/workspace/provision.ts");

const input = {
  project: "abcdefghijklmnopqrst",
  publishableKey: "sb_publishable_abcdefgh12345678",
  token: "sbp_fc_test_token",
  email: "owner@example.test",
  name: "Team",
  seatLimit: 2,
};
const origin = "https://" + input.project + ".supabase.co";
const management = "https://api.supabase.com/v1/projects/" + input.project;

test("Supabase setup rejects misplaced credentials before making requests", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => Response.json({}));
  for (const token of [
    "sbp_unscoped",
    "sbp_fc",
    "sb_secret_abcdefgh12345678",
    input.publishableKey,
    "eyJhbGciOiJIUzI1NiJ9.payload.signature",
  ]) {
    await assert.rejects(provision({ ...input, token }, "create"), {
      code: "INVALID_SCOPED_PAT",
    });
  }
  for (const publishableKey of ["sb_secret_abcdefgh12345678", input.token]) {
    await assert.rejects(provision({ ...input, publishableKey }, "create"), {
      code: "INVALID_PROJECT_KEY",
    });
  }
  assert.equal(fetch.mock.callCount(), 0);
});

for (const mode of ["create", "recover", "upgrade"]) {
  test(
    "Supabase " +
      mode +
      " keeps management, project and bootstrap credentials separate",
    async (t) => {
      const invite = {
        id: crypto.randomUUID(),
        claim: "b".repeat(64),
        token: "a".repeat(56),
        type: mode === "recover" ? "recovery" : "invite",
      };
      const fetch = t.mock.method(globalThis, "fetch", async (url, init) => {
        if (
          url === management + "/database/migrations" &&
          init.method === "GET"
        )
          return Response.json(mode === "create" ? [] : migrations);
        if (url === origin + "/functions/v1/" + workspaceSetupApi)
          return Response.json({ data: invite });
        return Response.json({});
      });
      const start = Date.now();
      const link = await provision(input, mode);
      const calls = fetch.mock.calls.map((c) => c.arguments);
      for (const [url, init] of calls) {
        assert.equal(init.redirect, "error");
        const headers = new Headers(init.headers);
        if (url.startsWith(management + "/")) {
          assert.equal(headers.get("authorization"), "Bearer " + input.token);
          assert.equal(headers.get("apikey"), null);
        } else {
          assert.ok(url.startsWith(origin + "/"));
          assert.equal(headers.get("apikey"), input.publishableKey);
          assert.equal(headers.get("authorization"), null);
        }
        assert.ok(!String(init.body).includes(input.token));
      }
      const authConfig = calls.find(
        ([url]) => url === management + "/config/auth",
      );
      assert.deepEqual(JSON.parse(authConfig[1].body), {
        disable_signup: true,
        mailer_otp_exp: 3600,
        uri_allow_list: "opendram://workspace/reset",
      });
      const deployments = calls
        .filter(([url]) => url.startsWith(management + "/functions/deploy?"))
        .map(([, init]) => JSON.parse(init.body.get("metadata")));
      assert.equal(deployments[0].name, workspaceApi);
      assert.equal(deployments[0].verify_jwt, true);
      const secrets = calls.filter(([url]) => url === management + "/secrets");
      if (mode === "upgrade") {
        assert.equal(secrets.length, 0);
        assert.equal(deployments.length, 1);
        assert.equal(link, null);
        return;
      }
      assert.equal(deployments[1].name, workspaceSetupApi);
      assert.equal(deployments[1].verify_jwt, false);
      const [bootstrap, expires] = JSON.parse(secrets[0][1].body);
      assert.notEqual(bootstrap.value, input.token);
      assert.ok(
        Number(expires.value) >= start + 300000 &&
          Number(expires.value) <= Date.now() + 300000,
      );
      const setup = calls.find(
        ([url]) => url === origin + "/functions/v1/" + workspaceSetupApi,
      );
      assert.equal(setup[1].headers["x-opendram-bootstrap"], bootstrap.value);
      assert.equal(secrets[1][1].method, "DELETE");
      assert.ok(!link.includes(input.token) && !link.includes(bootstrap.value));
      assert.equal(parseWorkspaceInvite(link).token, invite.token);
    },
  );
}

test("rejected project keys, PATs, missing permissions and expired bootstrap requests have distinct errors", async (t) => {
  let endpoint, status, code;
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    if (url === endpoint) return Response.json({ code }, { status });
    return Response.json(url.endsWith("/migrations") ? [] : {});
  });
  for (const [target, httpStatus, expected] of [
    [origin + "/auth/v1/settings", 401, "INVALID_PROJECT_KEY"],
    [origin + "/auth/v1/settings", 503, "WORKSPACE_UNREACHABLE"],
    [management + "/database/migrations", 401, "PAT_REJECTED"],
    [management + "/config/auth", 403, "PAT_PERMISSION_DENIED"],
    [origin + "/functions/v1/" + workspaceSetupApi, 403, "SETUP_EXPIRED"],
  ]) {
    endpoint = target;
    status = httpStatus;
    code = expected === "SETUP_EXPIRED" ? expected : undefined;
    await assert.rejects(provision(input, "create"), {
      code: expected,
      status,
    });
  }
  assert.equal(fetch.mock.calls.at(-1).arguments[1].method, "DELETE");
});

/** The Management API's Auth config, as the reset email switch sees it. */
function mockAuthConfig(t, config, keep = true) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, management + "/config/auth");
    assert.equal(init.headers.authorization, "Bearer " + input.token);
    calls.push(init.method);
    if (init.method === "PATCH") {
      calls.push(JSON.parse(init.body));
      if (keep) Object.assign(config, JSON.parse(init.body));
    }
    return Response.json(config);
  });
  return calls;
}

test("reset codes are turned on only when the project has SMTP and keeps the template", async (t) => {
  const target = { project: input.project, token: input.token };
  let calls = mockAuthConfig(t, { smtp_host: null });
  await assert.rejects(setResetEmail(target, "code"), {
    code: "RESET_CODES_NEED_SMTP",
  });
  assert.deepEqual(calls, ["GET"]);

  calls = mockAuthConfig(t, { smtp_host: "smtp.example.test" });
  await setResetEmail(target, "code");
  assert.deepEqual(
    calls.filter((call) => typeof call === "string"),
    ["GET", "PATCH", "GET"],
  );
  const sent = calls.find((call) => typeof call !== "string");
  assert.deepEqual(Object.keys(sent).sort(), [
    "mailer_subjects_recovery",
    "mailer_templates_recovery_content",
  ]);
  assert.match(sent.mailer_templates_recovery_content, /{{ .Token }}/);
  assert.doesNotMatch(
    sent.mailer_templates_recovery_content,
    /ConfirmationURL|TokenHash|href=/,
  );

  // Supabase accepted the request but kept its own email.
  mockAuthConfig(t, { smtp_host: "smtp.example.test" }, false);
  await assert.rejects(setResetEmail(target, "code"), {
    code: "RESET_CODES_UNAVAILABLE",
  });
});

test("reset links restore the standard email without needing SMTP", async (t) => {
  const target = { project: input.project, token: input.token };
  const calls = mockAuthConfig(t, { smtp_host: null });
  await setResetEmail(target, "link");
  assert.equal(calls[0], "PATCH");
  assert.equal(calls.length, 2);
  assert.match(calls[1].mailer_templates_recovery_content, /ConfirmationURL/);
  assert.doesNotMatch(calls[1].mailer_templates_recovery_content, /\.Token /);

  const fetch = t.mock.method(globalThis, "fetch", () => Response.json({}));
  await assert.rejects(
    setResetEmail({ ...target, token: "sbp_unscoped" }, "link"),
    {
      code: "INVALID_SCOPED_PAT",
    },
  );
  await assert.rejects(setResetEmail({ ...target, project: "nope" }, "code"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(setResetEmail(target, "sms"), {
    code: "INVALID_REQUEST",
  });
  assert.equal(fetch.mock.callCount(), 0);
});
