import * as sumsub from "../../src/main/sumsub.ts";
import type { HostOps } from "../../src/shared/host-ops.ts";
import { readRecords, saveRecords, snapshot, withLedger } from "./ledger.ts";
import { fail, type Role, type Sql } from "./common.ts";
import { withSecretStore, type SecretStore } from "./secrets.ts";

export async function provider(
  sql: Sql,
  actor: string,
  role: Role,
  body: Record<string, unknown>,
  workspace: { initialized: boolean; name: string },
  secrets: SecretStore,
) {
  if (!workspace.initialized) fail(409, "WORKSPACE_SETUP_REQUIRED");
  const op = body.op;
  if (
    (op === "kyc.sumsub.keys" ||
      op === "kyc.sumsub.connect" ||
      op === "kyc.sumsub.test" ||
      op === "kyc.sumsub.disconnect") &&
    role !== "owner"
  )
    fail(403, "OWNER_REQUIRED");
  if (
    (op === "kyc.sumsub.fetch" || op === "kyc.sumsub.kyt") &&
    role === "operator"
  )
    fail(403, "COMPLIANCE_REQUIRED");
  const records = await readRecords(sql);
  return withLedger(records, actor, workspace.name, async (engine) => {
    const deps = { engine, role: () => role };
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    const result = await withSecretStore(secrets, async () => {
      switch (op) {
        case "kyc.sumsub.keys":
          return sumsub.keyStatus(deps);
        case "kyc.sumsub.connect":
          return sumsub.connect(
            deps,
            payload as HostOps["kyc.sumsub.connect"]["payload"],
          );
        case "kyc.sumsub.test":
          return sumsub.test(deps);
        case "kyc.sumsub.disconnect":
          return sumsub.disconnect(deps);
        case "kyc.sumsub.start":
          return sumsub.start(deps, String(payload.subjectId ?? ""));
        case "kyc.sumsub.link":
          return sumsub.link(deps, String(payload.applicantId ?? ""));
        case "kyc.sumsub.fetch":
          return sumsub.fetchStatus(deps, String(payload.applicantId ?? ""));
        case "kyc.sumsub.kyt":
          return sumsub.submitKyt(deps, String(payload.txId ?? ""));
        default:
          fail(400, "UNKNOWN_ACTION");
      }
    });
    if (op !== "kyc.sumsub.keys") {
      await saveRecords(
        sql,
        records,
        await snapshot(engine.current!.paths.root),
      );
      await sql`update opendram.workspace set revision = revision + 1`;
    }
    return result;
  });
}
