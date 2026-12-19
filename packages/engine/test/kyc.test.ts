import assert from "node:assert/strict";
import { readFile, readdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { Engine } from "../src/protocol/engine.ts";
import { SCHEMA_VERSION } from "../src/schema/enums.ts";
import { hashRecord } from "../src/vault/canonical.ts";
import {
  approveKyc,
  expectFail,
  personAndWallets,
  tempDir,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";

test("new users start at not_started and cannot be booked until approved", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine, { approved: false });
    assert.equal(person.meta.kycStatus, "not_started");
    assert.equal(person.meta.currentApplicantId, null);
    const draft = unwrap(
      await engine.invoke("tx.draft.save", {
        tx: txInput({
          primarySubjectId: person.meta.id,
          toWalletId: w1.meta.id,
        }),
      }),
    );
    expectFail(
      await engine.invoke("tx.post", { id: draft.id }),
      "KYC_NOT_APPROVED",
    );
    // Drafts are never gated.
    assert.equal(
      unwrap(await engine.invoke("tx.draft.list", undefined)).length,
      1,
    );
    await approveKyc(engine, person.meta.id);
    const posted = unwrap(await engine.invoke("tx.post", { id: draft.id }));
    assert.equal(posted.status, "posted");
    assert.equal(posted.schemaVersion, SCHEMA_VERSION);
  });
});

test("manual KYC writes applicant.created + status_changed and denormalizes the subject", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const a = unwrap(
      await engine.invoke("applicant.manual", {
        subjectId: person.meta.id,
        kycStatus: "pending",
        docType: "passport",
        docCountry: "AM",
        nameOnDoc: "Test Person",
      }),
    );
    assert.equal(a.provider, "manual");
    assert.equal(a.providerRef, `manual:${a.id}`);
    assert.equal(a.levelName, "manual");
    assert.equal(a.kycStatus, "pending");
    const s = unwrap(
      await engine.invoke("subject.get", { id: person.meta.id }),
    );
    assert.equal(s.meta.kycStatus, "pending");
    assert.equal(s.meta.currentApplicantId, a.id);
    const history = unwrap(
      await engine.invoke("kyc.history", { subjectId: person.meta.id }),
    );
    assert.deepEqual(history.map((e) => e.type).reverse(), [
      "applicant.created",
      "applicant.status_changed",
    ]);
    expectFail(
      await engine.invoke("applicant.manual", {
        subjectId: person.meta.id,
        kycStatus: "rejected",
      }),
      "KYC_REASON_REQUIRED",
    );
  });
});

test("subject.upsert cannot set KYC fields", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const updated = unwrap(
      await engine.invoke("subject.upsert", {
        subject: {
          id: person.meta.id,
          kind: "natural_person",
          displayName: "Renamed",
          kycStatus: "approved",
          kycOverridden: true,
        },
      }),
    );
    assert.equal(updated.meta.displayName, "Renamed");
    assert.equal(updated.meta.kycStatus, "not_started");
    assert.equal(updated.meta.kycOverridden, false);
  });
});

test("override: operators refused, reason required, approval persists as overridden", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1 } = await personAndWallets(engine, { approved: false });
    const id = person.meta.id;
    expectFail(
      await engine.invoke("applicant.override", {
        subjectId: id,
        reasonText: "checked in person",
        actorRole: "operator",
      }),
      "KYC_OVERRIDE_FORBIDDEN",
    );
    expectFail(
      await engine.invoke("applicant.override", {
        subjectId: id,
        reasonText: "  ",
        actorRole: "compliance",
      }),
      "KYC_REASON_REQUIRED",
    );
    const a = unwrap(
      await engine.invoke("applicant.override", {
        subjectId: id,
        reasonText: "Passport checked at the desk",
        actorRole: "compliance",
      }),
    );
    assert.equal(a.kycStatus, "approved");
    assert.equal(a.overridden, true);
    assert.equal(a.provider, "manual");
    const s = unwrap(await engine.invoke("subject.get", { id }));
    assert.equal(s.meta.kycStatus, "approved");
    assert.equal(s.meta.kycOverridden, true);
    const override = unwrap(
      await engine.invoke("kyc.history", { subjectId: id }),
    )[0]!;
    assert.equal(override.type, "applicant.manual_override");
    assert.equal(override.actorRole, "compliance");
    assert.deepEqual(
      {
        from: override.payload.from_kyc_status,
        to: override.payload.to_kyc_status,
        code: override.payload.reason_code,
      },
      { from: "not_started", to: "approved", code: "staff_review" },
    );
    // Next booking (by anyone) goes through without asking again.
    unwrap(
      await engine.invoke("tx.post", {
        tx: txInput({ primarySubjectId: id, toWalletId: w1.meta.id }),
        actorRole: "operator",
      }),
    );
  });
});

test("Sumsub outcomes: link → fetch pending → fetch approved; override survives non-final fetch", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    const id = person.meta.id;
    expectFail(
      await engine.invoke("applicant.sumsub.created", {
        subjectId: id,
        providerRef: "65f0000000000000000000aa",
        externalUserId: id,
      }),
      "KYC_PROVIDER_NOT_CONNECTED",
    );
    const cfg = unwrap(
      await engine.invoke("kyc.connection.save", {
        displayName: "Sumsub",
        environment: "sandbox",
        levelName: "basic-kyc-level",
        tokenMasked: "sbx:abc…****",
        secretRef: "sumsub.test.sandbox",
        defaultForNewUsers: true,
        test: { ok: true, code: null },
      }),
    );
    assert.equal(cfg.defaultMethod, "sumsub");
    assert.equal(cfg.sumsub?.levelName, "basic-kyc-level");
    const created = unwrap(
      await engine.invoke("applicant.sumsub.created", {
        subjectId: id,
        providerRef: "65f0000000000000000000aa",
        externalUserId: id,
      }),
    );
    assert.equal(created.kycStatus, "not_started");
    assert.equal(created.flow, "link");
    const linked = unwrap(
      await engine.invoke("applicant.link.record", {
        applicantId: created.id,
        linkUrl: "https://in.sumsub.com/websdk/p/sbx_test",
        expiresAt: "2099-01-01T00:00:00+04:00",
        ttlSec: 1800,
      }),
    );
    assert.equal(linked.kycStatus, "link_issued");
    assert.equal(
      unwrap(await engine.invoke("subject.get", { id })).meta.kycStatus,
      "link_issued",
    );
    const init = unwrap(
      await engine.invoke("applicant.fetch.record", {
        applicantId: created.id,
        result: {
          review_status: "init",
          review_answer: null,
          review_reject_type: null,
          kyc_status: "not_started",
        },
      }),
    );
    assert.equal(
      init.kycStatus,
      "link_issued",
      "init while a link is out stays link_issued",
    );
    const pending = unwrap(
      await engine.invoke("applicant.fetch.record", {
        applicantId: created.id,
        result: {
          review_status: "pending",
          review_answer: null,
          review_reject_type: null,
          kyc_status: "pending",
        },
      }),
    );
    assert.equal(pending.kycStatus, "pending");
    unwrap(
      await engine.invoke("applicant.override", {
        subjectId: id,
        reasonText: "Regulator instruction",
        reasonCode: "cba_instruction",
        actorRole: "owner",
      }),
    );
    const stillPending = unwrap(
      await engine.invoke("applicant.fetch.record", {
        applicantId: created.id,
        result: {
          review_status: "pending",
          review_answer: null,
          review_reject_type: null,
          kyc_status: "pending",
        },
      }),
    );
    assert.equal(stillPending.kycStatus, "approved");
    assert.equal(stillPending.overridden, true);
    const green = unwrap(
      await engine.invoke("applicant.fetch.record", {
        applicantId: created.id,
        result: {
          review_status: "completed",
          review_answer: "green",
          review_reject_type: null,
          kyc_status: "approved",
          doc_type: "passport",
          doc_country: "AM",
        },
      }),
    );
    assert.equal(green.kycStatus, "approved");
    assert.equal(
      green.overridden,
      false,
      "a provider GREEN replaces the override",
    );
    const s = unwrap(await engine.invoke("subject.get", { id }));
    assert.equal(s.meta.kycOverridden, false);
    const types = unwrap(
      await engine.invoke("kyc.history", { subjectId: id }),
    ).map((e) => e.type);
    assert.ok(types.includes("provider.fetch_requested"));
    assert.ok(types.includes("applicant.fetched"));

    const disabled = unwrap(
      await engine.invoke("kyc.connection.disable", undefined),
    );
    assert.equal(disabled.defaultMethod, "manual");
    assert.equal(disabled.sumsub?.status, "disabled");
    expectFail(
      await engine.invoke("kyc.config.setDefault", { method: "sumsub" }),
      "KYC_PROVIDER_NOT_CONNECTED",
    );
  });
});

test("KYC chain verifies, survives reopen, and detects hand edits", async () => {
  const dir = await tempDir();
  const engine = new Engine({ actor: "test" });
  try {
    const created = unwrap(
      await engine.invoke("vault.create", {
        parentDir: dir,
        name: "Kyc",
        locale: "en",
      }),
    );
    const { person } = await personAndWallets(engine, { approved: false });
    await approveKyc(engine, person.meta.id);
    unwrap(
      await engine.invoke("applicant.override", {
        subjectId: person.meta.id,
        reasonText: "ok",
        actorRole: "compliance",
      }),
    );
    const v = unwrap(await engine.invoke("kyc.chain.verify", undefined));
    assert.deepEqual(v, { ok: true, breakAt: null, length: 3 });

    unwrap(await engine.invoke("vault.close", undefined));
    const reopened = unwrap(
      await engine.invoke("vault.open", { path: created.path }),
    );
    assert.equal(reopened.kycChainOk, true);
    const s = unwrap(
      await engine.invoke("subject.get", { id: person.meta.id }),
    );
    assert.equal(s.meta.kycOverridden, true);
    const list = unwrap(
      await engine.invoke("applicant.list", { subjectId: person.meta.id }),
    );
    assert.equal(list.length, 1);
    assert.equal(list[0]!.overridden, true);

    unwrap(await engine.invoke("vault.close", undefined));
    const file = path.join(created.path, "kyc", "events.jsonl");
    const lines = (await readFile(file, "utf8")).trim().split("\n");
    const tampered = JSON.parse(lines[1]!);
    tampered.payload.kyc_status = "rejected";
    lines[1] = JSON.stringify(tampered);
    await writeFile(file, lines.join("\n") + "\n");
    const broken = unwrap(
      await engine.invoke("vault.open", { path: created.path }),
    );
    assert.equal(broken.kycChainOk, false);
    // Sanity: the untouched first row still hashes the same.
    assert.equal(hashRecord(JSON.parse(lines[0]!)), JSON.parse(lines[0]!).hash);
  } finally {
    await engine.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("audit log for KYC events carries no document fields", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    unwrap(
      await engine.invoke("applicant.manual", {
        subjectId: person.meta.id,
        kycStatus: "approved",
        nameOnDoc: "SECRET NAME",
        docType: "passport",
      }),
    );
    const audit = await readFile(
      path.join(vaultPath, "audit", "events.jsonl"),
      "utf8",
    );
    assert.ok(!audit.includes("SECRET NAME"));
    const kyc = await readFile(
      path.join(vaultPath, "kyc", "events.jsonl"),
      "utf8",
    );
    assert.ok(kyc.includes("SECRET NAME"));
    assert.ok(
      (await readdir(path.join(vaultPath, "kyc"))).includes("AGENTS.md"),
    );
  });
});
