import type { z } from "zod";
import { EngineError } from "../protocol/errors.ts";

/** Zod → EngineError with the first failing field. Never leaks the Zod dump. */
export function validate<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  raw: unknown,
): T {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const field = issue?.path.join(".") || null;
  const isRequired =
    issue?.code === "invalid_type" &&
    (issue as { received?: string }).received === "undefined";
  throw new EngineError(isRequired ? "REQUIRED" : "VALIDATION", {
    field,
    detail: issue?.message,
  });
}
