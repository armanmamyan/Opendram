import { z } from "zod";
import { isoDateTime } from "./primitives.ts";

/** One line of audit/events.jsonl. Never contains document numbers or addresses. */
export const auditEventSchema = z.object({
  id: z.string().min(1),
  at: isoDateTime,
  actor: z.string(),
  action: z.string().min(1),
  entityType: z.string(),
  entityId: z.string(),
  detail: z.record(z.unknown()).default({}),
});
export type AuditEvent = z.infer<typeof auditEventSchema>;
