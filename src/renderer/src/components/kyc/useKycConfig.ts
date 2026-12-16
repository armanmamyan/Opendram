import type { KycConfig, KycMethod } from "@apollo/engine/schema";
import { call } from "../../lib/casp";
import { useOp } from "../../lib/store";

export function useKycConfig() {
  return useOp(() => call("kyc.config.get"), []);
}

export function sumsubActive(cfg: KycConfig | null | undefined): boolean {
  return cfg?.sumsub?.status === "active";
}

/** The vault default, falling back to manual if Sumsub was disconnected. */
export function effectiveDefault(cfg: KycConfig | null | undefined): KycMethod {
  const m = cfg?.defaultMethod ?? "manual";
  return m === "sumsub" && !sumsubActive(cfg) ? "manual" : m;
}
