import {
  audit,
  email,
  fail,
  occupancy,
  role,
  seatLimit,
  uuid,
  type Member,
  type Role,
  type Sql,
  type WorkspaceRow,
} from "./common.ts";
import { ai } from "./ai.ts";
import { transfer } from "./transfer.ts";
import { provider } from "./provider.ts";
import { cleanEvidence, evidence } from "./evidence.ts";
import { dispatchLedger, readRecords } from "./ledger.ts";
import type { ObjectStore } from "./object-store.ts";
import type { SecretStore } from "./secrets.ts";

export interface WorkspaceServices {
  storage: ObjectStore;
  secrets(sql: Sql): SecretStore;
  invite(
    sql: Sql,
    address: string,
    role: Role,
    actor: string,
  ): Promise<unknown>;
  recover(
    sql: Sql,
    target: { user_id: string; email: string },
    actor: string,
  ): Promise<unknown>;
  removed?(sql: Sql, id: string): Promise<void>;
}

export async function workspaceAction(
  sql: Sql,
  workspace: WorkspaceRow,
  member: Member,
  body: Record<string, unknown>,
  services: WorkspaceServices,
) {
  switch (body.action) {
    case "claim":
    case "profile":
      return {
        id: workspace.id,
        name: workspace.name,
        seatLimit: workspace.seat_limit,
        email: member.email,
        role: member.role,
        initialized: workspace.initialized,
        revision: String(workspace.revision),
      };
    case "evidence.cleanup":
      await cleanEvidence(sql, services.storage);
      return null;
    case "evidence.reserve":
    case "evidence.finish":
    case "evidence.locate":
    case "evidence.remove":
      return evidence(
        sql,
        member.user_id,
        member.role,
        body,
        workspace,
        services.storage,
      );
    case "ai.snapshot":
    case "ai.apply":
      return ai(sql, member.user_id, body, workspace);
    case "backup":
    case "import.begin":
    case "import.records":
    case "import.reserve":
    case "import.file":
    case "import.finish":
    case "import.cancel":
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      return transfer(sql, member.user_id, body, workspace, services.storage);
    case "snapshot": {
      if (member.role !== "operator")
        return {
          records: await readRecords(sql),
          revision: String(workspace.revision),
        };
      if (
        body.kind !== "export.xlsx" &&
        body.kind !== "export.pdf" &&
        body.kind !== "export.md" &&
        body.kind !== "export.instructionPdf"
      )
        fail(403, "COMPLIANCE_REQUIRED");
      const records = (await readRecords(sql)).filter(
        ({ name }) =>
          !name.startsWith("audit/") && !name.endsWith("/files.json"),
      );
      return { records, revision: String(workspace.revision) };
    }
    case "provider":
      return provider(
        sql,
        member.user_id,
        member.role,
        body,
        workspace,
        services.secrets(sql),
      );
    case "ledger":
      return dispatchLedger(sql, member.user_id, member.role, body, workspace);
    case "roster": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      const members =
        await sql`select user_id as id, email, role from opendram.members where active order by email`;
      const invites =
        await sql`select id, email, role, expires_at as "expiresAt" from opendram.invites
          where resolved_at is null and expires_at > now() order by email`;
      return {
        members,
        invites,
        occupied: await occupancy(sql),
        seatLimit: workspace.seat_limit,
      };
    }
    case "invite": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      if ((await occupancy(sql)) >= workspace.seat_limit)
        fail(409, "SEAT_LIMIT_REACHED");
      return services.invite(
        sql,
        email(body.email),
        role(body.role),
        member.user_id,
      );
    }
    case "cancelInvite": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      const [target] = await sql`update opendram.invites set resolved_at = now()
          where id = ${uuid(body.id)} and resolved_at is null returning user_id`;
      if (!target) fail(404, "INVITE_INVALID");
      await audit(
        sql,
        "member.invite_cancelled",
        member.user_id,
        target.user_id,
      );
      return null;
    }
    case "seatLimit": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      const limit = seatLimit(body.seatLimit);
      if (limit < (await occupancy(sql))) fail(409, "SEATS_OCCUPIED");
      await sql`update opendram.workspace set seat_limit = ${limit}`;
      await audit(sql, "workspace.seat_limit_changed", member.user_id, null);
      return null;
    }
    case "setRole":
    case "removeMember": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      const id = uuid(body.id);
      const [target] =
        await sql`select role from opendram.members where user_id = ${id} and active`;
      if (!target) fail(404, "MEMBER_NOT_FOUND");
      const newRole = body.action === "setRole" ? role(body.role) : null;
      if (target.role === "owner" && newRole !== "owner") {
        const [other] =
          await sql`select user_id from opendram.members where active and role = 'owner' and user_id <> ${id} limit 1`;
        if (!other) fail(409, "LAST_OWNER");
      }
      if (newRole)
        await sql`update opendram.members set role = ${newRole} where user_id = ${id}`;
      else
        await sql`update opendram.members set active = false, session_after = now() where user_id = ${id}`;
      if (!newRole) await services.removed?.(sql, id);
      await audit(
        sql,
        newRole ? "member.role_changed" : "member.removed",
        member.user_id,
        id,
      );
      return null;
    }
    case "recovery": {
      if (member.role !== "owner") fail(403, "OWNER_REQUIRED");
      const [target] = await sql<
        Pick<Member, "user_id" | "email">[]
      >`select user_id, email from opendram.members where user_id = ${uuid(body.id)} and active`;
      if (!target) fail(404, "MEMBER_NOT_FOUND");
      return services.recover(sql, target, member.user_id);
    }
    default:
      fail(400, "UNKNOWN_ACTION");
  }
}
