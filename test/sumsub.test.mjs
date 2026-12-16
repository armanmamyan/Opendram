import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, mock, test } from "node:test";

const userData = mkdtempSync(path.join(tmpdir(), "open-dram-sumsub-test-"));
let encryption = false;
mock.module("electron", {
  namedExports: {
    app: { isPackaged: true, getPath: () => userData },
    safeStorage: {
      isEncryptionAvailable: () => encryption,
      encryptString: (s) => Buffer.from(`enc:${s}`, "utf8"),
      decryptString: (b) => b.toString("utf8").replace(/^enc:/, ""),
    },
  },
});

const sumsub = await import("../src/main/sumsub.ts");
const { getSecret } = await import("../src/main/secrets.ts");
const { Engine } = await import("@apollo/engine");

after(() => rmSync(userData, { recursive: true, force: true }));

/** Scripted Sumsub: each entry matches a path prefix and returns [status, json]. */
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    const p = url.replace("https://api.sumsub.com", "");
    calls.push({
      path: p,
      method: init.method,
      headers: init.headers,
      body: init.body,
    });
    const route = routes.find(
      (r) => p.startsWith(r[0]) && (!r[3] || r[3] === init.method),
    );
    if (!route) throw new TypeError("fetch failed");
    const [, status, json] = route;
    return new Response(json === undefined ? "" : JSON.stringify(json), {
      status,
    });
  };
  fn.calls = calls;
  return fn;
}

async function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "open-dram-sumsub-vault-"));
  const engine = new Engine({ actor: "test" });
  await engine.call("vault.create", {
    parentDir: dir,
    name: "S",
    locale: "en",
  });
  const person = await engine.call("subject.upsert", {
    subject: {
      kind: "natural_person",
      displayName: "Anna P",
      firstName: "Anna",
      lastName: "P",
      email: "anna@example.test",
    },
  });
  return {
    engine,
    person,
    cleanup: async () => {
      await engine.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const probe404 = [
  "/resources/applicants/-;externalUserId=opendram-connection-check",
  404,
  { description: "not found" },
];
const keys = {
  environment: "sandbox",
  appToken: "sbx:token123456",
  appSecret: "s3cret",
  levelName: "basic-kyc-level",
};

test("refuses to store keys without OS encryption", async () => {
  const { engine, cleanup } = await setup();
  try {
    encryption = false;
    const out = await sumsub.connect(
      { engine, role: () => "owner", fetch: fakeFetch([probe404]) },
      keys,
    );
    assert.equal(out.ok, false);
    assert.equal(out.code, "SECRETS_UNAVAILABLE");
    assert.equal((await engine.call("kyc.config.get", undefined)).sumsub, null);
  } finally {
    await cleanup();
  }
});

test("connect: 401 rejected, env mismatch rejected, 404 probe accepted and keys kept off the vault", async () => {
  const { engine, cleanup } = await setup();
  try {
    encryption = true;
    const deps = (routes) => ({
      engine,
      role: () => "owner",
      fetch: fakeFetch(routes),
    });
    const bad = await sumsub.connect(
      deps([
        ["/resources/applicants/", 401, { description: "Invalid signature" }],
      ]),
      keys,
    );
    assert.equal(bad.code, "SUMSUB_AUTH");
    assert.equal(bad.detail, "Invalid signature");
    const env = await sumsub.connect(deps([probe404]), {
      ...keys,
      environment: "production",
    });
    assert.equal(env.code, "SUMSUB_ENV_MISMATCH");

    const f = fakeFetch([probe404]);
    const ok = await sumsub.connect(
      { engine, role: () => "owner", fetch: f },
      { ...keys, defaultForNewUsers: true },
    );
    assert.equal(ok.ok, true);
    assert.equal(ok.config.defaultMethod, "sumsub");
    assert.equal(ok.config.sumsub.tokenMasked, "sbx:tok…****");
    assert.match(f.calls[0].headers["X-App-Access-Sig"], /^[0-9a-f]{64}$/);
    const ref = ok.config.sumsub.secretRef;
    assert.equal(getSecret(ref).appSecret, "s3cret");
    assert.ok(!JSON.stringify(ok.config).includes("s3cret"));
    const status = await sumsub.keyStatus({ engine, role: () => "owner" });
    assert.deepEqual(status, { encryptionAvailable: true, keysPresent: true });
  } finally {
    await cleanup();
  }
});

test("start: level error keeps the user at not_started; link failure keeps applicant; retry reuses it", async () => {
  const { engine, person, cleanup } = await setup();
  try {
    encryption = true;
    await sumsub.connect(
      { engine, role: () => "owner", fetch: fakeFetch([probe404]) },
      keys,
    );
    const id = person.meta.id;

    const lvl = await sumsub.start(
      {
        engine,
        role: () => "operator",
        fetch: fakeFetch([
          [
            "/resources/applicants?levelName=",
            400,
            { description: "Level 'basic-kyc-level' not found" },
          ],
        ]),
      },
      id,
    );
    assert.equal(lvl.ok, false);
    assert.equal(lvl.stage, "none");
    assert.equal(lvl.code, "SUMSUB_LEVEL");
    assert.equal(
      (await engine.call("subject.get", { id })).meta.kycStatus,
      "not_started",
    );
    assert.equal(
      (await engine.call("applicant.list", { subjectId: id })).length,
      0,
    );

    const linkFail = await sumsub.start(
      {
        engine,
        role: () => "operator",
        fetch: fakeFetch([
          [
            "/resources/applicants?levelName=",
            201,
            { id: "65f0000000000000000000aa" },
          ],
          ["/resources/sdkIntegrations/", 500, { description: "boom" }],
        ]),
      },
      id,
    );
    assert.equal(linkFail.ok, false);
    assert.equal(linkFail.stage, "created");
    assert.equal(linkFail.applicant.providerRef, "65f0000000000000000000aa");

    const f = fakeFetch([
      [
        "/resources/sdkIntegrations/",
        200,
        { url: "https://in.sumsub.com/websdk/p/sbx_abc" },
      ],
    ]);
    const retry = await sumsub.start(
      { engine, role: () => "operator", fetch: f },
      id,
    );
    assert.equal(retry.ok, true);
    assert.equal(retry.stage, "link");
    assert.equal(
      f.calls.length,
      1,
      "retry does not create a second Sumsub applicant",
    );
    assert.equal(JSON.parse(f.calls[0].body).userId, id);
    assert.equal(retry.applicant.kycStatus, "link_issued");
    assert.equal(
      retry.applicant.lastLinkUrl,
      "https://in.sumsub.com/websdk/p/sbx_abc",
    );
    const s = (await engine.call("subject.get", { id })).meta;
    assert.equal(s.kycStatus, "link_issued");
    const events = await engine.call("kyc.history", { subjectId: id });
    assert.ok(events.every((e) => e.actorRole === "operator"));
    assert.ok(!JSON.stringify(events).includes("s3cret"));

    const fetched = await sumsub.fetchStatus(
      {
        engine,
        role: () => "operator",
        fetch: fakeFetch([
          [
            "/resources/applicants/65f0000000000000000000aa/one",
            200,
            {
              id: "65f0000000000000000000aa",
              review: {
                reviewStatus: "completed",
                reviewResult: { reviewAnswer: "GREEN" },
              },
              info: { idDocs: [{ idDocType: "PASSPORT", country: "ARM" }] },
            },
          ],
        ]),
      },
      retry.applicant.id,
    );
    assert.equal(fetched.ok, true);
    assert.equal(fetched.applicant.kycStatus, "approved");
    assert.equal(
      (await engine.call("subject.get", { id })).meta.kycStatus,
      "approved",
    );
  } finally {
    await cleanup();
  }
});

test("duplicate externalUserId reuses the existing Sumsub applicant", async () => {
  const { engine, person, cleanup } = await setup();
  try {
    encryption = true;
    await sumsub.connect(
      { engine, role: () => "owner", fetch: fakeFetch([probe404]) },
      keys,
    );
    const out = await sumsub.start(
      {
        engine,
        role: () => "owner",
        fetch: fakeFetch([
          [
            "/resources/applicants?levelName=",
            409,
            { description: "Applicant with external user id already exists" },
          ],
          [
            "/resources/applicants/-;externalUserId=",
            200,
            { id: "65f0000000000000000000bb" },
          ],
          [
            "/resources/sdkIntegrations/",
            200,
            { url: "https://in.sumsub.com/websdk/p/sbx_dup" },
          ],
        ]),
      },
      person.meta.id,
    );
    assert.equal(out.ok, true);
    assert.equal(out.applicant.providerRef, "65f0000000000000000000bb");
  } finally {
    await cleanup();
  }
});

test("network failure is reported, not thrown", async () => {
  const { engine, person, cleanup } = await setup();
  try {
    encryption = true;
    await sumsub.connect(
      { engine, role: () => "owner", fetch: fakeFetch([probe404]) },
      keys,
    );
    const out = await sumsub.start(
      { engine, role: () => "owner", fetch: fakeFetch([]) },
      person.meta.id,
    );
    assert.equal(out.ok, false);
    assert.equal(out.code, "SUMSUB_NETWORK");
  } finally {
    await cleanup();
  }
});

test("KYT: posted transaction is scored and matched rules are recorded", async () => {
  const { engine, person, cleanup } = await setup();
  try {
    encryption = true;
    await sumsub.connect(
      { engine, role: () => "owner", fetch: fakeFetch([probe404]) },
      keys,
    );
    await sumsub.start(
      {
        engine,
        role: () => "owner",
        fetch: fakeFetch([
          [
            "/resources/applicants?levelName=",
            200,
            { id: "65f0000000000000000000cc" },
          ],
          [
            "/resources/sdkIntegrations/",
            200,
            { url: "https://in.sumsub.com/websdk/p/sbx_kyt" },
          ],
        ]),
      },
      person.meta.id,
    );
    await engine.call("applicant.manual", {
      subjectId: person.meta.id,
      kycStatus: "approved",
      amlStatus: "clear",
    });
    const tx = await engine.call("tx.post", {
      tx: {
        bookedAt: "2026-09-02T13:50:00+04:00",
        direction: "buy",
        kind: "otc",
        asset: "BTC",
        qty: "0.01",
        price: "60000",
        quoteCcy: "USD",
        network: "bitcoin",
        primarySubjectId: person.meta.id,
      },
    });
    const noKeys = await sumsub.submitKyt(
      { engine, role: () => "operator", fetch: fakeFetch([]) },
      tx.id,
    );
    assert.equal(noKeys.ok, false);
    assert.equal(noKeys.code, "SUMSUB_NETWORK");
    const f = fakeFetch([
      [
        "/resources/applicants/65f0000000000000000000cc/kyt/txns/-/data",
        200,
        {
          id: "kyt-1",
          score: 30,
          review: {
            reviewStatus: "completed",
            reviewResult: { reviewAnswer: "GREEN" },
          },
          scoringResult: {
            matchedRules: [
              {
                id: "r9",
                title: "New counterparty",
                score: 30,
                action: "score",
              },
            ],
          },
        },
        "POST",
      ],
    ]);
    const out = await sumsub.submitKyt(
      { engine, role: () => "operator", fetch: f },
      tx.id,
    );
    assert.equal(out.ok, true);
    assert.equal(out.view.rows.length, 2);
    assert.equal(
      out.view.rows.find((r) => r.ruleId === "r9")?.factor,
      "New counterparty",
    );
    assert.equal(out.view.rows[0].actorRole, "operator");
    const sent = JSON.parse(f.calls[0].body);
    assert.equal(sent.txnId, tx.id);
    assert.equal(sent.info.cryptoParams.cryptoChain, "BTC");
    assert.match(f.calls[0].headers["X-App-Access-Sig"], /^[0-9a-f]{64}$/);
  } finally {
    await cleanup();
  }
});
