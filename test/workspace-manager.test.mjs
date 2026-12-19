import assert from "node:assert/strict";
import { mock, test } from "node:test";
mock.module("electron", {
  namedExports: {
    app: {},
    safeStorage: { isEncryptionAvailable: () => false },
  },
});
const { WorkspaceManager } = await import("../src/main/workspace/manager.ts");
const connection = {
  project: "abcdefghijklmnopqrst",
  publishableKey: "sb_publishable_abcdefgh12345678",
  email: "owner@example.com",
  password: "test-password",
};
const profile = {
  id: crypto.randomUUID(),
  name: "Team",
  email: connection.email,
  initialized: true,
  role: "owner",
  seatLimit: 2,
  revision: "1",
};
const token = { access_token: "test", refresh_token: "test", expires_in: 3600 };

test("remote edits refresh all views, failures preserve sessions, revoked access closes them", async (t) => {
  const events = [];
  const manager = new WorkspaceManager((op) => events.push(op));
  t.after(() => manager.close());
  let respond = () => Response.json({ data: profile });
  t.mock.method(globalThis, "fetch", async (url, init) =>
    url.includes("/auth/")
      ? Response.json(token)
      : respond(JSON.parse(init.body)),
  );
  await manager.signIn(connection);
  respond = () =>
    Response.json({ data: { revision: "2", result: { ok: true } } });
  await manager.invoke("vault.stat");
  await manager.invoke("naming.get");
  assert.deepEqual(events, ["vault.open", "workspace.refresh"]);
  assert.equal(manager.status().profile.revision, "2");
  respond = () =>
    Response.json({ code: "WORKSPACE_UNREACHABLE" }, { status: 503 });
  await assert.rejects(manager.invoke("vault.stat"), {
    code: "WORKSPACE_UNREACHABLE",
  });
  assert.equal(manager.status().offline, true);
  assert.equal(events.at(-1), "workspace.offline");
  respond = () =>
    Response.json({ data: { ...profile, revision: "3", role: "operator" } });
  await manager.reopen(connection);
  assert.equal(manager.status().profile.role, "operator");
  assert.equal(manager.status().offline, false);
  assert.ok(events.includes("workspace.permissions"));
  let attempted = 0;
  respond = (body) => {
    assert.equal(body.revision, "3");
    attempted++;
    return Response.json({ code: "WORKSPACE_CHANGED" }, { status: 409 });
  };
  await assert.rejects(
    manager.invoke("case.upsert", { case: { title: "Someone edited this" } }),
    { code: "WORKSPACE_CHANGED" },
  );
  assert.equal(attempted, 1);
  assert.equal(events.at(-1), "workspace.refresh");
  respond = () =>
    Response.json({ code: "MEMBERSHIP_REQUIRED" }, { status: 403 });
  await assert.rejects(manager.invoke("vault.stat"), {
    code: "MEMBERSHIP_REQUIRED",
  });
  assert.equal(manager.status(), null);
  assert.equal(events.at(-1), "vault.close");
});

test("a successful invite is returned without waiting for another network request", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.includes("/auth/")) return Response.json(token);
    const { action } = JSON.parse(init.body);
    calls.push(action);
    if (calls.length > 2) throw new Error("offline");
    return Response.json({
      data:
        action === "profile"
          ? profile
          : {
              id: crypto.randomUUID(),
              type: "invite",
              token: "a".repeat(56),
              claim: "b".repeat(64),
            },
    });
  });
  await manager.signIn(connection);
  const link = await manager.memberAction({
    action: "invite",
    email: "new@example.com",
    role: "operator",
  });
  assert.match(link, /^opendram:\/\/workspace\/join#/);
  assert.deepEqual(calls, ["profile", "invite"]);
});

const { joinLink } = await import("../src/shared/workspace.ts");
const invitation = {
  ...connection,
  id: crypto.randomUUID(),
  token: "a".repeat(56),
  claim: "b".repeat(64),
  type: "invite",
};

for (const type of ["invite", "magiclink", "recovery"]) {
  test(
    "after Supabase saves the password, retries resume only the workspace step for " +
      type,
    async (t) => {
      const manager = new WorkspaceManager(() => {});
      t.after(() => manager.close());
      const link = joinLink({ ...invitation, type });
      const requests = [];
      let attempts = 0;
      t.mock.method(globalThis, "fetch", async (url, init) => {
        const path = new URL(url).pathname;
        requests.push({
          path,
          method: init.method,
          body: JSON.parse(init.body),
          headers: init.headers,
        });
        if (path === "/auth/v1/verify") return Response.json(token);
        if (path === "/auth/v1/user")
          return Response.json({ id: crypto.randomUUID() });
        if (!attempts++)
          return Response.json({ code: "BOOT_ERROR" }, { status: 503 });
        return Response.json({ data: profile });
      });
      await assert.rejects(manager.accept(link, null), {
        code: "INVITE_INVALID",
      });
      assert.deepEqual(await manager.accept(link, "Գաղտնաբառ123!"), {
        passwordSaved: true,
        issue: "ACTIVATION_FUNCTION",
        status: 503,
      });
      assert.equal(manager.selected, false);
      await assert.rejects(
        manager.accept(
          joinLink({ ...invitation, id: crypto.randomUUID() }),
          null,
        ),
        { code: "INVITE_INVALID" },
      );
      assert.equal((await manager.accept(link, null)).profile.id, profile.id);
      assert.equal(requests.length, 4);
      assert.equal(requests[0].body.token_hash, invitation.token);
      assert.deepEqual(requests[1].body, { password: "Գաղտնաբառ123!" });
      assert.equal(requests[1].method, "PUT");
      assert.deepEqual(requests[2], requests[3]);
      assert.equal(
        requests[2].body.action,
        type === "recovery" ? "profile" : "claim",
      );
      assert.equal(
        requests[2].headers.authorization,
        "Bearer " + token.access_token,
      );
      assert.ok(!("password" in requests[2].body));
      await assert.rejects(manager.accept(link, null), {
        code: "INVITE_INVALID",
      });
    },
  );
}

test("owner setup preserves the session and identifies claim failures", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const link = joinLink(invitation);
  const responses = [
    ["INTERNAL", 409, "ACTIVATION_FAILED"],
    ["WORKSPACE_INITIALIZATION_FAILED", 500, "WORKSPACE_INITIALIZATION_FAILED"],
    ["WORKSPACE_SETUP_REQUIRED", 409, "WORKSPACE_SETUP_REQUIRED"],
    ["WORKSPACE_CHAIN_BROKEN", 409, "WORKSPACE_CHAIN_BROKEN"],
    ["OTHER_CONFLICT", 409, "ACTIVATION_FAILED"],
  ];
  let authCalls = 0;
  let response;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("/auth/")) {
      authCalls++;
      return Response.json(token);
    }
    return response;
  });
  for (const [index, [code, status, issue]] of responses.entries()) {
    response = Response.json({ ok: false, code }, { status });
    assert.deepEqual(
      await manager.accept(link, index ? null : connection.password),
      {
        passwordSaved: true,
        issue,
        status,
      },
    );
  }
  response = Response.json({ data: profile });
  assert.equal((await manager.accept(link, null)).profile.id, profile.id);
  assert.equal(authCalls, 2);
});

test("a rejected password can be corrected without reusing the one-time link", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const link = joinLink(invitation);
  let verifies = 0;
  let updates = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/verify")) {
      verifies++;
      return Response.json(token);
    }
    if (url.endsWith("/user")) {
      updates++;
      if (updates === 1)
        return Response.json(
          { code: 422, error_code: "weak_password" },
          { status: 422 },
        );
      if (updates === 2)
        return Response.json({ code: "same_password" }, { status: 422 });
      return Response.json({});
    }
    return Response.json({ data: profile });
  });
  await assert.rejects(manager.accept(link, connection.password), {
    code: "PASSWORD_WEAK",
  });
  await assert.rejects(manager.accept(link, null), { code: "INVITE_INVALID" });
  await assert.rejects(manager.accept(link, connection.password), {
    code: "PASSWORD_UNCHANGED",
  });
  assert.equal(
    (await manager.accept(link, "new-test-password")).profile.id,
    profile.id,
  );
  assert.equal(verifies, 1);
  assert.equal(updates, 3);
});

test("signing out keeps the workspace and email, and forgetting removes them", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const logouts = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.includes("/logout")) {
      logouts.push(init.headers.authorization);
      return new Response(null, { status: 204 });
    }
    return url.includes("/auth/")
      ? Response.json(token)
      : Response.json({ data: profile });
  });
  await manager.signIn(connection);
  assert.equal(manager.list()[0].signedIn, true);
  await manager.signOut();
  assert.equal(manager.status(), null);
  assert.deepEqual(logouts, ["Bearer test"]);
  assert.deepEqual(manager.list(), [
    {
      project: connection.project,
      publishableKey: connection.publishableKey,
      provider: undefined,
      origin: undefined,
      name: profile.name,
      email: profile.email,
      signedIn: false,
    },
  ]);
  await assert.rejects(manager.reopen(connection), {
    code: "SIGN_IN_REQUIRED",
  });

  // What the list returns is enough to sign in with an email and password.
  const [saved] = manager.list();
  await manager.signIn({ ...saved, password: connection.password });
  assert.equal(manager.list().length, 1);
  await manager.forget(saved);
  assert.equal(manager.status(), null);
  assert.deepEqual(manager.list(), []);
  assert.equal(logouts.length, 2);
});

test("only a rejected session asks for the password again", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  let expires_in = 0;
  let refresh = () => Response.json({ ...token, expires_in });
  let data = () => Response.json({ data: profile });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.includes("refresh_token")) return refresh();
    return url.includes("/auth/")
      ? Response.json({ ...token, expires_in })
      : data();
  });
  await manager.signIn(connection);
  manager.close();

  refresh = () => Promise.reject(new TypeError("offline"));
  await assert.rejects(manager.reopen(connection), {
    code: "WORKSPACE_UNREACHABLE",
  });
  refresh = () =>
    Response.json({ code: "over_request_rate_limit" }, { status: 429 });
  await assert.rejects(manager.reopen(connection), {
    code: "WORKSPACE_AUTH_RATE_LIMIT",
  });
  refresh = () =>
    Response.json({ code: "refresh_token_not_found" }, { status: 400 });
  await assert.rejects(manager.reopen(connection), {
    code: "SIGN_IN_REQUIRED",
  });

  expires_in = 3600;
  refresh = () => Response.json({ ...token, expires_in });
  data = () => Response.json({ code: "MEMBERSHIP_REQUIRED" }, { status: 403 });
  await assert.rejects(manager.reopen(connection), {
    code: "MEMBERSHIP_REQUIRED",
  });
  data = () => Response.json({ data: profile });
  assert.equal((await manager.reopen(connection)).profile.id, profile.id);
});

const resetAccount = {
  project: connection.project,
  publishableKey: connection.publishableKey,
  email: " Owner@Example.com ",
};
const newPassword = "new-test-password";
const landed = (fields) =>
  "opendram://workspace/reset#" +
  new URLSearchParams({
    access_token: "a.b.c",
    refresh_token: "emailed-refresh",
    type: "recovery",
    ...fields,
  });

/** Supabase Auth and the workspace function, as the reset flow sees them. */
function mockReset(
  t,
  { email = connection.email, recover, update, verify, open } = {},
) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (raw, init) => {
    const url = new URL(raw);
    requests.push({
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      method: init.method ?? "GET",
      body: init.body ? JSON.parse(init.body) : null,
      headers: init.headers,
    });
    if (url.pathname === "/auth/v1/recover")
      return recover?.() ?? Response.json({});
    if (url.pathname === "/auth/v1/verify")
      return verify?.() ?? Response.json({ ...token, user: { email } });
    if (url.pathname === "/auth/v1/user")
      return init.method === "PUT"
        ? (update?.() ?? Response.json({}))
        : Response.json({ email });
    if (url.pathname.startsWith("/auth/v1/")) return Response.json(token);
    return open?.() ?? Response.json({ data: profile });
  });
  return requests;
}

for (const [name, link, exchange] of [
  [
    "the app link",
    landed(),
    { path: "/auth/v1/token", body: { refresh_token: "emailed-refresh" } },
  ],
  [
    "the page a project without the app redirect ends on",
    landed().replace("opendram://workspace/reset", "http://localhost:3000/"),
    { path: "/auth/v1/token", body: { refresh_token: "emailed-refresh" } },
  ],
  [
    "the unopened link from the email",
    `https://${connection.project}.supabase.co/auth/v1/verify?token=${"a".repeat(56)}&type=recovery&redirect_to=http://localhost:3000`,
    {
      path: "/auth/v1/verify",
      body: { token_hash: "a".repeat(56), type: "recovery" },
    },
  ],
]) {
  test("a forgotten password is reset with " + name, async (t) => {
    const manager = new WorkspaceManager(() => {});
    t.after(() => manager.close());
    const requests = mockReset(t);
    await manager.requestReset(resetAccount);
    assert.equal(requests[0].path, "/auth/v1/recover");
    assert.deepEqual(requests[0].query, {
      redirect_to: "opendram://workspace/reset",
    });
    assert.deepEqual(requests[0].body, { email: connection.email });
    const opened = await manager.accept(link, newPassword);
    assert.equal(opened.profile.id, profile.id);
    assert.equal(requests[1].path, exchange.path);
    assert.deepEqual(requests[1].body, exchange.body);
    assert.deepEqual(
      requests.slice(2).map(({ method, path }) => method + " " + path),
      [
        "GET /auth/v1/user",
        "PUT /auth/v1/user",
        "POST /functions/v1/opendram-workspace-v1",
      ],
    );
    assert.deepEqual(requests[3].body, { password: newPassword });
    assert.deepEqual(requests[4].body, { action: "profile" });
    // The request is spent once the workspace opens.
    await assert.rejects(manager.accept(link, newPassword), {
      code: "RESET_LINK_INVALID",
    });
  });
}

test("a reset link is refused unless this device asked for that account", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const requests = mockReset(t, { email: "attacker@example.com" });
  await assert.rejects(manager.accept(landed(), newPassword), {
    code: "RESET_LINK_INVALID",
  });
  assert.equal(requests.length, 0);
  await manager.requestReset(resetAccount);
  await assert.rejects(manager.accept(landed(), newPassword), {
    code: "RESET_LINK_INVALID",
  });
  assert.ok(!requests.some(({ method }) => method === "PUT"));
  assert.equal(manager.selected, false);
});

test("a rejected new password keeps the reset session", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  let updates = 0;
  const requests = mockReset(t, {
    update: () =>
      updates++
        ? Response.json({})
        : Response.json({ error_code: "weak_password" }, { status: 422 }),
  });
  await manager.requestReset(resetAccount);
  await assert.rejects(manager.accept(landed(), "short"), {
    code: "INVALID_PASSWORD",
  });
  await assert.rejects(manager.accept(landed(), newPassword), {
    code: "PASSWORD_WEAK",
  });
  await manager.accept(landed(), newPassword + "!");
  assert.equal(
    requests.filter(({ path }) => path === "/auth/v1/token").length,
    1,
  );
});

test("reset email failures say what to do next", async (t) => {
  const manager = new WorkspaceManager(() => {});
  let response;
  const requests = mockReset(t, { recover: () => response });
  for (const [status, error_code, code] of [
    [400, "email_address_not_authorized", "RESET_EMAIL_UNAVAILABLE"],
    [500, "unexpected_failure", "RESET_EMAIL_UNAVAILABLE"],
    [429, "over_email_send_rate_limit", "RESET_EMAIL_LIMIT"],
  ]) {
    response = Response.json({ error_code }, { status });
    await assert.rejects(manager.requestReset(resetAccount), { code, status });
  }
  const sent = requests.length;
  await assert.rejects(
    manager.requestReset({ ...resetAccount, email: "not-an-email" }),
    { code: "INVALID_EMAIL" },
  );
  await assert.rejects(
    manager.requestReset({ ...resetAccount, provider: "neon" }),
    { code: "INVALID_REQUEST" },
  );
  assert.equal(requests.length, sent);
  // A failed request leaves nothing for a link to match.
  await assert.rejects(manager.accept(landed(), newPassword), {
    code: "RESET_LINK_INVALID",
  });
});

test("an emailed code is checked before the password form and opens the workspace once", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  const requests = mockReset(t);
  await assert.rejects(manager.verifyReset("012345"), {
    code: "RESET_CODE_INVALID",
  });
  assert.equal(requests.length, 0);
  await manager.requestReset(resetAccount);
  await assert.rejects(manager.verifyReset("123abc"), {
    code: "RESET_CODE_INVALID",
  });
  assert.equal(requests.length, 1);
  await manager.verifyReset(" 012 345 ");
  assert.equal(manager.selected, false);
  assert.equal(requests[1].path, "/auth/v1/verify");
  assert.deepEqual(requests[1].body, {
    type: "recovery",
    email: connection.email,
    token: "012345",
  });
  await assert.rejects(manager.accept("012345", "short"), {
    code: "INVALID_PASSWORD",
  });
  const opened = await manager.accept("012345", newPassword);
  assert.equal(opened.profile.id, profile.id);
  assert.deepEqual(
    requests.slice(2).map(({ method, path }) => method + " " + path),
    ["PUT /auth/v1/user", "POST /functions/v1/opendram-workspace-v1"],
  );
  assert.deepEqual(requests[2].body, { password: newPassword });
  assert.deepEqual(requests[3].body, { action: "profile" });
  // The request is spent once the workspace opens.
  await assert.rejects(manager.accept("012345", newPassword), {
    code: "RESET_CODE_INVALID",
  });
  assert.equal(requests.length, 4);
});

test("a code is refused when expired, rate limited, for another account or from an earlier request", async (t) => {
  const manager = new WorkspaceManager(() => {});
  t.after(() => manager.close());
  let response;
  const requests = mockReset(t, { verify: () => response });
  await manager.requestReset(resetAccount);
  for (const [status, error_code, code] of [
    [403, "otp_expired", "RESET_CODE_INVALID"],
    [429, "over_request_rate_limit", "WORKSPACE_AUTH_RATE_LIMIT"],
  ]) {
    response = Response.json({ error_code }, { status });
    await assert.rejects(manager.verifyReset("12345678"), { code });
  }
  response = Response.json({ ...token, user: { email: "other@example.test" } });
  await assert.rejects(manager.verifyReset("12345678"), {
    code: "RESET_CODE_INVALID",
  });
  response = undefined;
  await manager.verifyReset("12345678");
  // Asking again drops the session the earlier code earned.
  await manager.requestReset(resetAccount);
  response = Response.json({ error_code: "otp_expired" }, { status: 403 });
  await assert.rejects(manager.accept("12345678", newPassword), {
    code: "RESET_CODE_INVALID",
  });
  assert.equal(requests.filter((r) => r.method === "PUT").length, 0);
  assert.equal(manager.selected, false);
});
