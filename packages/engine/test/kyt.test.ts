import assert from "node:assert/strict";
import { test } from "node:test";
import {
  amlStatusOf,
  kytSubmitRequest,
  normalizeApplicant,
  normalizeKyt,
} from "../src/kyc/sumsub.ts";
import { severityOf, sumsubDate } from "../src/vault/kyt.ts";
import {
  expectFail,
  personAndWallets,
  txInput,
  unwrap,
  withVault,
} from "./helpers.ts";
import type { Engine } from "../src/protocol/engine.ts";

async function postedTx(engine: Engine) {
  const { person, w1 } = await personAndWallets(engine);
  const tx = unwrap(
    await engine.invoke("tx.post", {
      tx: txInput({
        primarySubjectId: person.meta.id,
        toWalletId: w1.meta.id,
        network: "bitcoin",
      }),
    }),
  );
  return { person, w1, tx };
}

test("Sumsub applicant: screening labels become AML hit and risk signals", () => {
  const json = {
    review: {
      reviewStatus: "completed",
      reviewResult: {
        reviewAnswer: "RED",
        reviewRejectType: "FINAL",
        rejectLabels: ["SANCTIONS", "BAD_PROOF_OF_ADDRESS"],
        clientComment: "Sanctions list match",
      },
    },
    riskLabels: { device: ["VPN_USAGE"], email: [] },
    tags: ["high-volume"],
    assessment: { totalScore: 82 },
  };
  const out = normalizeApplicant(json);
  assert.equal(out.aml_status, "hit");
  assert.equal(out.risk_score, 82);
  assert.equal(out.review_comment, "Sanctions list match");
  assert.deepEqual(
    out.risk_signals.map((s) => `${s.source}:${s.category}:${s.code}`),
    [
      "reject_label:aml:SANCTIONS",
      "reject_label:review:BAD_PROOF_OF_ADDRESS",
      "risk_label:device:VPN_USAGE",
      "tag:tag:high-volume",
    ],
  );
  assert.equal(
    amlStatusOf({
      review: {
        reviewStatus: "completed",
        reviewResult: { reviewAnswer: "GREEN" },
      },
    }),
    "clear",
  );
  assert.equal(amlStatusOf({ review: { reviewStatus: "pending" } }), "unknown");
});

test("Sumsub fetch stores risk signals on the applicant", async () => {
  await withVault(async ({ engine }) => {
    const { person } = await personAndWallets(engine, { approved: false });
    unwrap(
      await engine.invoke("kyc.connection.save", {
        displayName: "Sumsub",
        environment: "sandbox",
        levelName: "basic-kyc-level",
        tokenMasked: "sbx:abc…****",
        secretRef: "sumsub.test.sandbox",
        test: { ok: true, code: null },
      }),
    );
    const a = unwrap(
      await engine.invoke("applicant.sumsub.created", {
        subjectId: person.meta.id,
        providerRef: "65f0000000000000000000aa",
        externalUserId: person.meta.id,
      }),
    );
    const fetched = unwrap(
      await engine.invoke("applicant.fetch.record", {
        applicantId: a.id,
        result: normalizeApplicant({
          review: {
            reviewStatus: "completed",
            reviewResult: { reviewAnswer: "GREEN" },
          },
          tags: ["pep-checked"],
          assessment: { totalScore: 12 },
        }),
      }),
    );
    assert.equal(fetched.amlStatus, "clear");
    assert.equal(fetched.riskScore, 12);
    assert.equal(fetched.riskSignals[0]?.code, "pep-checked");
    assert.equal(
      unwrap(await engine.invoke("kyc.chain.verify", undefined)).ok,
      true,
    );
  });
});

test("KYT: manual factors, override, withdrawal and a hash chain", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { tx } = await postedTx(engine);
    let view = unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Mixer exposure",
        category: "exposure",
        severity: "high",
        score: 70,
      }),
    );
    const first = view.rows[0]!;
    view = unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Large first deposit",
        severity: "medium",
      }),
    );
    assert.equal(view.highest, "high");
    view = unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "Mixer exposure",
        severity: "low",
        supersedesId: first.id,
        note: "Exposure is 0.1%, below policy",
      }),
    );
    assert.equal(view.highest, "medium");
    assert.equal(view.rows.length, 2);
    const medium = view.rows.find((r) => r.severity === "medium")!;
    view = unwrap(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: medium.factor,
        severity: medium.severity,
        supersedesId: medium.id,
        removed: true,
      }),
    );
    assert.deepEqual(
      view.rows.map((r) => r.severity),
      ["low"],
    );
    assert.equal(view.history.length, 4);
    expectFail(
      await engine.invoke("kyt.record", {
        txId: tx.id,
        factor: "x",
        severity: "low",
        removed: true,
      }),
      "REQUIRED",
    );
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.equal(
      unwrap(await engine.invoke("kyt.chain.verify", undefined)).ok,
      true,
    );
    assert.deepEqual(unwrap(await engine.invoke("kyt.summary", undefined)), {
      [tx.id]: "low",
    });
  });
});

test("KYT: a new Sumsub batch replaces the previous one", async () => {
  await withVault(async ({ engine }) => {
    const { tx } = await postedTx(engine);
    const scored = normalizeKyt({
      id: "sumsub-txn-1",
      score: 85,
      review: {
        reviewStatus: "completed",
        reviewResult: { reviewAnswer: "GREEN" },
      },
      scoringResult: {
        matchedRules: [
          {
            id: "r1",
            title: "High-risk counterparty",
            score: 60,
            action: "onHold",
          },
          { id: "r2", name: "Velocity", score: 25, action: "score" },
        ],
      },
    });
    assert.equal(scored.provider_ref, "sumsub-txn-1");
    assert.equal(scored.review_answer, "green");
    let view = unwrap(
      await engine.invoke("kyt.sumsub.record", { txId: tx.id, result: scored }),
    );
    assert.equal(view.rows.length, 3);
    assert.equal(view.highest, "high");
    assert.equal(view.rows[0]?.decision, "hold");
    view = unwrap(
      await engine.invoke("kyt.sumsub.record", {
        txId: tx.id,
        result: normalizeKyt({ id: "sumsub-txn-1", score: 5 }),
      }),
    );
    assert.equal(view.rows.length, 1);
    assert.equal(view.highest, "low");
    assert.equal(view.lastSumsubAt !== null, true);
  });
});

test("KYT: Sumsub request needs an applicant and maps the transaction", async () => {
  await withVault(async ({ engine }) => {
    const { person, w1, tx } = await postedTx(engine);
    expectFail(
      await engine.invoke("kyt.sumsub.payload", { txId: tx.id }),
      "KYT_NO_APPLICANT",
    );
    unwrap(
      await engine.invoke("kyc.connection.save", {
        displayName: "Sumsub",
        environment: "sandbox",
        levelName: "basic-kyc-level",
        tokenMasked: "sbx:abc…****",
        secretRef: "sumsub.test.sandbox",
        test: { ok: true, code: null },
      }),
    );
    unwrap(
      await engine.invoke("applicant.sumsub.created", {
        subjectId: person.meta.id,
        providerRef: "65f0000000000000000000aa",
        externalUserId: person.meta.id,
      }),
    );
    const { applicantRef, body } = unwrap(
      await engine.invoke("kyt.sumsub.payload", { txId: tx.id }),
    );
    assert.equal(applicantRef, "65f0000000000000000000aa");
    assert.equal(body.txnId, tx.id);
    assert.equal(body.txnDate, "2026-09-02 13:50:00+0400");
    assert.equal(body.info.direction, "out");
    assert.equal(body.info.amount, 0.015);
    assert.equal(body.info.cryptoParams?.cryptoChain, "BTC");
    assert.equal(body.counterparty?.paymentMethod?.accountId, w1.meta.address);
    const req = kytSubmitRequest(applicantRef, body);
    assert.equal(
      req.path,
      "/resources/applicants/65f0000000000000000000aa/kyt/txns/-/data",
    );
  });
});

test("KYT: severity mapping", () => {
  assert.deepEqual(severityOf(10, "reject"), {
    severity: "severe",
    decision: "block",
  });
  assert.deepEqual(severityOf(null, null, "red"), {
    severity: "severe",
    decision: "block",
  });
  assert.deepEqual(severityOf(50, "score", "green"), {
    severity: "medium",
    decision: "allow",
  });
  assert.equal(sumsubDate("2026-09-02T13:50Z"), "2026-09-02 13:50:00+0000");
});
