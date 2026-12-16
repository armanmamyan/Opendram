import assert from "node:assert/strict";
import test from "node:test";
import {
  joinLink,
  neonOrigin,
  neonStagingUrl,
  parseWorkspaceInvite,
  workspaceOrigin,
} from "../src/shared/workspace.ts";
import { isVaultRecord } from "../src/shared/workspace-records.ts";

const invitation = {
  project: "abcdefghijklmnopqrst",
  publishableKey: "sb_publishable_abcdefgh12345678",
  id: "8b9a7395-b5bd-450f-8774-9e38f453552c",
  token: "a".repeat(56),
  claim: "b".repeat(64),
  type: "invite",
};

test("workspace invitations round-trip and use the selected Supabase project only", () => {
  const link = joinLink(invitation);
  assert.deepEqual(parseWorkspaceInvite(link), invitation);
  assert.equal(
    workspaceOrigin(invitation.project),
    "https://abcdefghijklmnopqrst.supabase.co",
  );
  for (const value of [
    link.replace("opendram:", "https:"),
    link.replace("workspace/join", "someone@workspace/join"),
    link.replace("workspace/join", "workspace/join?unexpected=1"),
    link.replace("project=abcdefghijklmnopqrst", "project=evil.example"),
    link.replace("sb_publishable_", "sb_secret_"),
  ])
    assert.throws(() => parseWorkspaceInvite(value));
  assert.throws(() => workspaceOrigin("victim.supabase.co@evil.example"));
});

test("workspace transfer accepts vault records and excludes paths outside its record set", () => {
  for (const name of [
    "vault.yaml",
    "subjects/SUB-1.md",
    "subjects/SUB-1/files.json",
    "transactions/2026/11.jsonl",
  ])
    assert.equal(isVaultRecord(name), true, name);
  for (const name of [
    "../vault.yaml",
    "subjects/../wallets/test.md",
    "subjects/SUB-1/files/FILE-1.pdf",
    "/vault.yaml",
    "config/../vault.yaml",
    "seed/subjects/SUB-1.md",
    ".agents/skills/SKILL.md",
  ])
    assert.equal(isVaultRecord(name), false, name);
});

test("Neon invite links target only the workspace function and omit management credentials", () => {
  const origin =
    "https://br-wispy-brook-a1b2c3d4-opendramworkspacev1.compute.c-2.us-east-2.aws.neon.tech";
  const neon = {
    ...invitation,
    provider: "neon",
    project: "green-breeze-123456",
    origin,
    publishableKey: "",
    workspaceId: "b9911446-ba6a-4952-9378-36e59e0a8918",
    token: "a".repeat(64),
    claim: "",
  };
  const link = joinLink(neon);
  assert.deepEqual(parseWorkspaceInvite(link), neon);
  assert.deepEqual(
    parseWorkspaceInvite(joinLink({ ...neon, type: "recovery" })),
    { ...neon, type: "recovery" },
  );
  assert.equal(neonOrigin(origin + "/"), origin);
  assert(!link.includes("key="));
  assert(!link.includes("claim="));
  for (const value of [
    origin + ".example.com",
    origin + "/sign-in",
    origin + "?redirect=1",
    origin.replace("https:", "http:"),
    origin.replace("br-wispy", "user@br-wispy"),
    origin.replace("opendramworkspacev1", "otherfunction"),
  ]) {
    assert.throws(() => neonOrigin(value), value);
    assert.throws(
      () =>
        parseWorkspaceInvite(
          link.replace(encodeURIComponent(origin), encodeURIComponent(value)),
        ),
      value,
    );
  }
  const id = neon.id;
  const upload = `https://br-wispy-brook-a1b2c3d4.storage.c-2.us-east-2.aws.neon.tech/opendram-evidence/staging/${id}?X-Amz-Signature=a`;
  assert.equal(neonStagingUrl(upload, origin, id), upload);
  for (const value of [
    upload.replace("br-wispy", "br-other"),
    upload.replace("/staging/", "/evidence/"),
    upload.replace("/opendram-evidence/", "/another-bucket/"),
    upload.replace("X-Amz-Signature", "unexpected"),
  ])
    assert.throws(() => neonStagingUrl(value, origin, id), value);
});
