import type { EngineFailure } from "@apollo/engine/protocol";
import { CaspError } from "../../lib/casp";

export function failureOf(err: unknown): EngineFailure | null {
  return err instanceof CaspError ? err.failure : null;
}
