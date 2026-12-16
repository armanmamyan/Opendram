import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  classifyError,
  createApplicantRequest,
  environmentOfToken,
  mapReview,
  maskToken,
  normalizeApplicant,
  sign,
  signedHeaders,
  websdkLinkRequest,
} from "../src/kyc/sumsub.ts";

test("signature is HMAC-SHA256 hex over ts + METHOD + path + body", () => {
  const body =
    '{"ttlInSecs":600,"userId":"johndoeID","levelName":"basic-kyc-level"}';
  const expected = createHmac("sha256", "secret")
    .update(`1607551635POST/resources/accessTokens/sdk${body}`)
    .digest("hex");
  assert.equal(
    sign(1607551635, "post", "/resources/accessTokens/sdk", body, "secret"),
    expected,
  );
  const h = signedHeaders(
    { method: "GET", path: "/resources/applicants/abc/one", body: "" },
    "sbx:token",
    "secret",
    1700000000,
  );
  assert.equal(h["X-App-Token"], "sbx:token");
  assert.equal(h["X-App-Access-Ts"], "1700000000");
  assert.match(h["X-App-Access-Sig"]!, /^[0-9a-f]{64}$/);
  assert.equal(h["Content-Type"], undefined);
});

test("review mapper follows spec §4", () => {
  const cases: [Parameters<typeof mapReview>[0], string][] = [
    [{ reviewStatus: "init" }, "not_started"],
    [{ reviewStatus: "pending" }, "pending"],
    [{ reviewStatus: "queued" }, "pending"],
    [{ reviewStatus: "onHold" }, "pending"],
    [
      { reviewStatus: "completed", reviewResult: { reviewAnswer: "GREEN" } },
      "approved",
    ],
    [
      {
        reviewStatus: "completed",
        reviewResult: { reviewAnswer: "RED", reviewRejectType: "RETRY" },
      },
      "need_docs",
    ],
    [
      {
        reviewStatus: "completed",
        reviewResult: { reviewAnswer: "RED", reviewRejectType: "FINAL" },
      },
      "rejected",
    ],
    [null, "not_started"],
  ];
  for (const [review, kyc] of cases)
    assert.equal(mapReview(review).kyc_status, kyc, JSON.stringify(review));
  assert.equal(
    mapReview({
      reviewStatus: "completed",
      reviewResult: { reviewAnswer: "GREEN" },
    }).review_answer,
    "green",
  );
});

test("applicant normalization picks the ID document and converts countries", () => {
  const n = normalizeApplicant({
    id: "65f0000000000000000000aa",
    inspectionId: "insp1",
    review: {
      reviewStatus: "completed",
      reviewResult: { reviewAnswer: "GREEN" },
    },
    info: {
      firstName: "Anna",
      lastName: "Petrosyan",
      dob: "1990-02-03",
      idDocs: [
        { idDocType: "SELFIE" },
        { idDocType: "PASSPORT", country: "ARM", validUntil: "2031-05-01" },
      ],
    },
  });
  assert.equal(n.kyc_status, "approved");
  assert.equal(n.doc_type, "passport");
  assert.equal(n.doc_country, "AM");
  assert.equal(n.doc_valid_until, "2031-05-01");
  assert.equal(n.name_on_doc, "Anna Petrosyan");
  assert.equal(n.dob_on_doc, "1990-02-03");
  assert.equal(n.inspection_id, "insp1");
});

test("request builders: individual, company, link", () => {
  const ind = createApplicantRequest("basic kyc", {
    externalUserId: "SUB-1",
    type: "individual",
    email: "a@example.com",
    firstName: "Anna",
    lastName: "P",
    dob: "1990-02-03",
    country: "AM",
  });
  assert.equal(ind.path, "/resources/applicants?levelName=basic%20kyc");
  const body = JSON.parse(ind.body);
  assert.equal(body.fixedInfo.country, "ARM");
  assert.equal(body.type, undefined);
  const co = JSON.parse(
    createApplicantRequest("kyb", {
      externalUserId: "SUB-2",
      type: "company",
      legalName: "Example LLC",
      registrationNumber: "123",
      country: "AM",
    }).body,
  );
  assert.equal(co.type, "company");
  assert.equal(co.fixedInfo.companyInfo.companyName, "Example LLC");
  const link = websdkLinkRequest("basic", {
    externalUserId: "SUB-1",
    email: "a@example.com",
  });
  assert.equal(link.path, "/resources/sdkIntegrations/levels/-/websdkLink");
  assert.deepEqual(JSON.parse(link.body), {
    levelName: "basic",
    userId: "SUB-1",
    ttlInSecs: 1800,
    applicantIdentifiers: { email: "a@example.com" },
  });
});

test("errors, tokens", () => {
  assert.equal(classifyError(401, {}), "SUMSUB_AUTH");
  assert.equal(
    classifyError(400, { description: "Level 'x' not found" }),
    "SUMSUB_LEVEL",
  );
  assert.equal(classifyError(409, {}), "SUMSUB_DUPLICATE");
  assert.equal(classifyError(404, {}), "SUMSUB_NOT_FOUND");
  assert.equal(classifyError(null, null), "SUMSUB_NETWORK");
  assert.equal(environmentOfToken("sbx:abc"), "sandbox");
  assert.equal(environmentOfToken("prd:abc"), "production");
  assert.equal(environmentOfToken("abc"), null);
  assert.equal(maskToken("sbx:uY12345678"), "sbx:uY1…****");
});
