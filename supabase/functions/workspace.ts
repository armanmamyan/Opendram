import {
  audit,
  authUser,
  db,
  digest,
  equalsSecret,
  fail,
  generateLink,
  getMember,
  invite,
  lockWorkspace,
  serve,
  uuid,
} from "./runtime.ts";

import { initializeLedger, readOnlyRequest } from "./ledger.ts";
import {
  workspaceAction,
  type WorkspaceServices,
} from "./workspace-actions.ts";
import { supabaseStorage } from "./supabase-storage.ts";
import { supabaseSecrets } from "./supabase-secrets.ts";

const services: WorkspaceServices = {
  storage: supabaseStorage,
  secrets: supabaseSecrets,
  invite,
  async recover(sql, target, actor) {
    const link = await generateLink(target.email, "recovery");
    await audit(sql, "member.recovery_issued", actor, target.user_id);
    return {
      id: crypto.randomUUID(),
      claim: "0".repeat(64),
      token: link.token,
      type: link.type,
    };
  },
};

serve(async (request, body) => {
  const user = await authUser(request);
  return db.begin(async (sql) => {
    const workspace = await lockWorkspace(sql, readOnlyRequest(body));
    if (body.action === "claim") {
      const id = uuid(body.id);
      const claim = typeof body.claim === "string" ? body.claim : "";
      if (!/^[\da-f]{64}$/i.test(claim)) fail(403, "INVITE_INVALID");
      const [pending] = await sql`select * from opendram.invites
        where id = ${id} and user_id = ${user.id}
        and ((resolved_at is null and expires_at > now()) or accepted_session = ${user.session})`;
      if (!pending || !equalsSecret(await digest(claim), pending.claim_digest))
        fail(403, "INVITE_INVALID");
      if (!pending.accepted_session) {
        const [session] =
          await sql`select created_at from auth.sessions where id = ${user.session} and user_id = ${user.id}`;
        if (!session) fail(401, "SIGN_IN_REQUIRED");
        await sql`insert into opendram.members (user_id, email, role, session_after)
          values (${user.id}, ${pending.email}, ${pending.role}, ${session.created_at})
          on conflict (user_id) do update set active = true, role = excluded.role,
            session_after = excluded.session_after`;
        await sql`update opendram.invites set resolved_at = now(), accepted_session = ${user.session} where id = ${id}`;
        await audit(sql, "member.joined", user.id, user.id);
        if (!workspace.initialized && pending.role === "owner") {
          await initializeLedger(sql, user.id, workspace.name);
          workspace.initialized = true;
          workspace.revision = "1";
        }
      }
    }
    const member = await getMember(sql, user);
    return workspaceAction(sql, workspace, member, body, services);
  });
});
