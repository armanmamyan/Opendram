import {
  audit,
  db,
  email,
  equalsSecret,
  fail,
  generateLink,
  invite,
  seatLimit,
  serve,
} from "./runtime.ts";

serve(async (request, body) => {
  const credential = Deno.env.get("OPENDRAM_BOOTSTRAP");
  const expiry = Number(Deno.env.get("OPENDRAM_BOOTSTRAP_EXPIRES"));
  const presented = request.headers.get("x-opendram-bootstrap") ?? "";
  if (
    !credential ||
    !(expiry > Date.now()) ||
    !equalsSecret(presented, credential)
  )
    fail(403, "SETUP_EXPIRED");
  const address = email(body.email);
  return db.begin(async (sql) => {
    await sql`select pg_advisory_xact_lock(72315890)`;
    const [workspace] = await sql`select id from opendram.workspace for update`;
    const [owner] =
      await sql`select user_id from opendram.members where active and role = 'owner'`;
    if (body.action === "recover") {
      const [member] = await sql`select user_id from opendram.members
        where email = ${address} and active and role = 'owner'`;
      if (!member) fail(404, "OWNER_NOT_FOUND");
      const link = await generateLink(address, "recovery");
      await audit(sql, "owner.recovery_issued", null, member.user_id);
      return {
        id: crypto.randomUUID(),
        claim: "0".repeat(64),
        token: link.token,
        type: link.type,
      };
    }
    if (owner) fail(409, "WORKSPACE_EXISTS");
    if (!workspace) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length > 120) fail(400, "INVALID_NAME");
      await sql`insert into opendram.workspace (name, seat_limit) values (${name}, ${seatLimit(body.seatLimit)})`;
    }
    await sql`update opendram.invites set resolved_at = now() where resolved_at is null`;
    return invite(sql, address, "owner", null);
  });
});
