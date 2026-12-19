import assert from "node:assert/strict";
import test from "node:test";
import {
  joinLink,
  neonOrigin,
  neonStagingUrl,
  parseSignInLink,
  parseWorkspaceInvite,
  projectReference,
  readSignInLink,
  sameConnection,
  signInLink,
  validProject,
  validSetupDraft,
  workspaceHost,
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

test("Supabase setup accepts project references and first-party URLs", () => {
  const id = invitation.project;
  for (const input of [
    id,
    ` https://${id}.supabase.co/ `,
    `https://supabase.com/dashboard/project/${id}/settings/general`,
  ])
    assert.equal(projectReference(input), id);
  for (const input of [
    `https://${id}.supabase.co.example.org`,
    `https://${id}.supabase.co@other.example`,
    "other",
  ])
    assert.equal(validProject(projectReference(input)), false);
});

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

test("setup drafts keep typed details and only a valid activation link", () => {
  const draft = {
    provider: "supabase",
    project: invitation.project,
    publishableKey: invitation.publishableKey,
    name: "Desk team",
    email: "owner@example.com",
    seatLimit: 3,
    savedAt: Date.now(),
  };
  assert.ok(validSetupDraft(draft));
  // Half-typed project fields are still worth keeping.
  assert.ok(validSetupDraft({ ...draft, project: "https://abc" }));
  assert.ok(validSetupDraft({ ...draft, link: joinLink(invitation) }));
  assert.equal(validSetupDraft({ ...draft, link: "https://evil.test" }), false);
  assert.equal(validSetupDraft({ ...draft, seatLimit: Number.NaN }), false);
  assert.equal(validSetupDraft({ ...draft, name: "x".repeat(121) }), false);
  assert.equal(validSetupDraft({ ...draft, provider: "other" }), false);
  assert.equal(validSetupDraft(null), false);
});

test("sameConnection tolerates a half-typed Neon draft", () => {
  assert.ok(sameConnection(invitation, { ...invitation, publishableKey: "" }));
  assert.equal(
    sameConnection(invitation, {
      ...invitation,
      project: "zyxwvutsrqponmlkjihg",
    }),
    false,
  );
  assert.ok(
    sameConnection(
      { provider: "neon", project: "p1", publishableKey: "" },
      { provider: "neon", project: "p1", publishableKey: "" },
    ),
  );
});

test("sign-in links carry only the workspace address and reject anything else", () => {
  const supabase = {
    provider: "supabase",
    project: "abcdefghijklmnopqrst",
    publishableKey: "sb_publishable_abcdefgh12345678",
  };
  const link = signInLink({
    ...supabase,
    name: "Team",
    email: "owner@example.com",
    credentials: { access_token: "secret" },
  });
  assert.deepEqual(
    [...new URLSearchParams(new URL(link).hash.slice(1)).keys()],
    ["project", "key"],
  );
  assert.deepEqual(parseSignInLink(` ${link}\n`), supabase);
  assert.equal(workspaceHost(supabase), "abcdefghijklmnopqrst.supabase.co");

  const neon = {
    provider: "neon",
    origin:
      "https://br-test-123-opendramworkspacev1.compute.c-2.us-east-2.aws.neon.tech",
    project: "",
    publishableKey: "",
  };
  assert.deepEqual(parseSignInLink(signInLink(neon)), neon);

  for (const value of [
    "",
    "not a link",
    link.replace("opendram:", "https:"),
    link.replace("/sign-in", "/join"),
    link.replace("workspace/", "someone@workspace/"),
    link.replace("sign-in#", "sign-in?x=1#"),
    link.replace("project=abcdefghijklmnopqrst", "project=evil.example"),
    link.replace("sb_publishable_", "sb_secret_"),
    "opendram://workspace/sign-in#provider=neon&origin=https://evil.example",
  ])
    assert.equal(readSignInLink(value), null, value);
  assert.throws(() => parseWorkspaceInvite(link));
});
