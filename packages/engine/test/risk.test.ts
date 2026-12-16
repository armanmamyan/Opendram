import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { scoreRiskForm } from "../src/vault/risk.ts";
import { DEFAULT_RISK_FORMS } from "../src/vault/risk-default.ts";
import { expectFail, personAndWallets, unwrap, withVault } from "./helpers.ts";

const form = DEFAULT_RISK_FORMS[0]!;
const lowAnswers = {
  pep: "no",
  sanctions: "no",
  country: "standard",
  cba_designation: "no",
  source_of_funds: "documented",
  unusual_activity: "no",
};

test("scoreRiskForm: weights add up and thresholds pick the level", () => {
  assert.deepEqual(
    { ...scoreRiskForm(form, lowAnswers), breakdown: undefined },
    { score: 0, level: "low", breakdown: undefined, missing: [] },
  );
  assert.equal(
    scoreRiskForm(form, {
      ...lowAnswers,
      source_of_funds: "partial",
      non_face_to_face: "yes",
    }).level,
    "medium",
  );
  assert.equal(
    scoreRiskForm(form, { ...lowAnswers, pep: "yes" }).level,
    "high",
  );
  assert.equal(
    scoreRiskForm(form, { ...lowAnswers, sanctions: "yes" }).level,
    "prohibited",
  );
  const banded = scoreRiskForm(form, {
    ...lowAnswers,
    monthly_volume_amd: 25_000_000,
  });
  assert.equal(banded.score, 25);
  assert.equal(
    banded.breakdown.find((b) => b.questionId === "monthly_volume_amd")?.weight,
    25,
  );
  assert.deepEqual(scoreRiskForm(form, { pep: "no" }).missing, [
    "sanctions",
    "country",
    "cba_designation",
    "source_of_funds",
    "unusual_activity",
  ]);
});

test("risk forms: built-in default, save creates versions, invalid forms refused", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const list = unwrap(await engine.invoke("riskForm.list", undefined));
    assert.equal(list.length, 1);
    assert.equal(list[0]!.builtIn, true);
    const { builtIn: _b, version: _v, ...draft } = list[0]!;
    const saved = unwrap(
      await engine.invoke("riskForm.save", {
        form: {
          ...draft,
          thresholds: { medium: 15, high: 35, prohibited: 100 },
        },
      }),
    );
    assert.equal(saved.version, 2);
    const again = unwrap(
      await engine.invoke("riskForm.save", { form: { ...draft } }),
    );
    assert.equal(again.version, 3);
    assert.equal(
      existsSync(
        path.join(
          vaultPath,
          "config/risk-forms/.versions/am-cdd-high-risk.v2.yaml",
        ),
      ),
      true,
    );
    expectFail(
      await engine.invoke("riskForm.save", {
        form: {
          id: "tx-check",
          name: { en: "Tx check" },
          appliesTo: "tx",
          thresholds: { medium: 10, high: 20, prohibited: null },
          questions: [
            {
              id: "q",
              type: "choice",
              label: { en: "Only one" },
              options: [{ value: "a", label: { en: "A" }, weight: 1 }],
            },
          ],
        },
      }),
      "RISK_FORM_INVALID",
    );
    expectFail(
      await engine.invoke("riskForm.save", {
        form: {
          ...draft,
          thresholds: { medium: 50, high: 10, prohibited: null },
        },
      }),
      "VALIDATION",
    );
    unwrap(
      await engine.invoke("riskForm.setActive", {
        id: "am-cdd-high-risk",
        active: false,
      }),
    );
    assert.equal(
      unwrap(await engine.invoke("riskForm.list", undefined)).length,
      0,
    );
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    const reopened = unwrap(
      await engine.invoke("riskForm.get", { id: "am-cdd-high-risk" }),
    );
    assert.equal(reopened.version, 4);
    assert.equal(reopened.active, false);
  });
});

test("risk assessment: required answers, apply sets the user's risk, chain verifies", async () => {
  await withVault(async ({ engine, vaultPath }) => {
    const { person } = await personAndWallets(engine);
    assert.equal(person.meta.risk, "medium");
    const prefill = unwrap(
      await engine.invoke("risk.prefill", {
        formId: "am-cdd-high-risk",
        targetKind: "subject",
        targetId: person.meta.id,
      }),
    );
    // personAndWallets approves with manual AML "clear".
    assert.deepEqual(prefill, { sanctions: "no" });
    const missing = await engine.invoke("risk.assess", {
      formId: "am-cdd-high-risk",
      targetKind: "subject",
      targetId: person.meta.id,
      answers: { pep: "yes" },
    });
    expectFail(missing, "REQUIRED");
    const a = unwrap(
      await engine.invoke("risk.assess", {
        formId: "am-cdd-high-risk",
        targetKind: "subject",
        targetId: person.meta.id,
        answers: { ...lowAnswers, pep: "yes" },
        note: "Deputy minister's brother",
      }),
    );
    assert.equal(a.level, "high");
    assert.equal(a.score, 40);
    unwrap(
      await engine.invoke("risk.apply", {
        assessmentId: a.id,
        actorRole: "compliance",
      }),
    );
    const subject = unwrap(
      await engine.invoke("subject.get", { id: person.meta.id }),
    );
    assert.equal(subject.meta.risk, "high");
    const list = unwrap(
      await engine.invoke("risk.assessments.list", {
        targetKind: "subject",
        targetId: person.meta.id,
      }),
    );
    assert.equal(list.length, 1);
    assert.notEqual(list[0]!.appliedAt, null);
    unwrap(await engine.invoke("vault.open", { path: vaultPath }));
    assert.equal(
      unwrap(await engine.invoke("risk.chain.verify", undefined)).ok,
      true,
    );
  });
});
