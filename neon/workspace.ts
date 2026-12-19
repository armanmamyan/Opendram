import { readOnlyRequest } from "../supabase/functions/ledger.ts";
import { timingSafeEqual } from "node:crypto";
import {
  errorResponse,
  fail,
  RequestError,
  lockWorkspace,
  respond,
  uuid,
} from "../supabase/functions/common.ts";
import { evidenceLimit } from "../supabase/functions/object-store.ts";
import {
  workspaceAction,
  type WorkspaceServices,
} from "../supabase/functions/workspace-actions.ts";
import {
  accept,
  db,
  getMember,
  invite,
  recover,
  revokeSessions,
  session,
  signIn,
  signOut,
} from "./auth.ts";
import {
  secrets,
  storage,
  uploadLifetime,
  uploadUrl,
  verifyStorage,
} from "./storage.ts";

const services: WorkspaceServices = {
  storage,
  secrets,
  invite,
  recover,
  removed: revokeSessions,
};

async function handle(request: Request, body: Record<string, unknown>) {
  switch (body.action) {
    case "setup.verify": {
      const auth = Buffer.from(request.headers.get("authorization") ?? "");
      const expected = Buffer.from(
        `Bearer ${process.env.OPENDRAM_AUTH_SECRET!}`,
      );
      if (auth.length !== expected.length || !timingSafeEqual(auth, expected))
        fail(401, "SIGN_IN_REQUIRED");
      const [workspace] = await db`select id from opendram.workspace`;
      if (!workspace) fail(409, "WORKSPACE_SETUP_REQUIRED");
      await verifyStorage();
      return { id: workspace.id, protocol: 1 };
    }
    case "auth.signIn":
      return signIn(body);
    case "auth.accept":
      return accept(body);
    case "auth.signOut":
      return signOut(request);
  }

  const user = await session(request);
  return db.begin(async (sql) => {
    const workspace = await lockWorkspace(sql, readOnlyRequest(body));
    const member = await getMember(sql, user);
    if (body.action === "evidence.upload") {
      const id = uuid(body.objectId);
      const size = body.size;
      if (
        typeof size !== "number" ||
        !Number.isSafeInteger(size) ||
        size < 0 ||
        size > evidenceLimit
      )
        fail(413, "FILE_TOO_LARGE");
      const [entry] =
        await sql`update opendram.evidence set staging_expires_at = now() + ${uploadLifetime + 60} * interval '1 second'
        where object_id = ${id} and uploaded_by = ${member.user_id} and state = 'pending'
        and created_at > now() - interval '1 hour' and (import_id is null or ${member.role} = 'owner')
        returning object_id`;
      if (!entry) fail(404, "FILE_NOT_FOUND");
      return { url: await uploadUrl(id, size) };
    }
    return workspaceAction(sql, workspace, member, body, services);
  });
}

async function download(request: Request, objectId: string) {
  try {
    const id = uuid(objectId);
    const user = await session(request);
    const object = await db.begin(async (sql) => {
      await lockWorkspace(sql);
      const member = await getMember(sql, user);
      if (member.role === "operator") fail(403, "COMPLIANCE_REQUIRED");
      const [entry] =
        await sql`select 1 from opendram.evidence where object_id = ${id} and state = 'ready'`;
      if (!entry) fail(404, "FILE_NOT_FOUND");
      return storage.read(id);
    });
    if (!object.ok || !object.body) fail(404, "FILE_NOT_FOUND");
    return new Response(object.body, {
      headers: {
        "content-type": "application/octet-stream",
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export default {
  fetch(request: Request) {
    if (process.env.OPENDRAM_BRANCH_ID !== process.env.NEON_BRANCH_ID)
      return errorResponse(new RequestError(503, "NEON_FUNCTION_UNAVAILABLE"));
    const path = new URL(request.url).pathname;
    if (request.method === "GET" && path.startsWith("/evidence/"))
      return download(request, path.slice("/evidence/".length));
    if (path !== "/") return errorResponse(new RequestError(404, "NOT_FOUND"));
    return respond(request, (body) => handle(request, body));
  },
};
