import { en } from "../i18n/en";
import { hy } from "../i18n/hy";
import { ru } from "../i18n/ru";
import type {
  EngineFailure,
  EngineResult,
  OpName,
  OpPayload,
  OpResult,
} from "@apollo/engine/protocol";
import type {
  HostEvent,
  HostOpName,
  HostOpPayload,
  HostOpResult,
} from "../../../shared/host-ops";

/**
 * The renderer's only door to data. In Electron it is `window.casp` (preload
 * bridge). In a plain browser (Phase B dev) it falls back to the HTTP bridge
 * that runs the real engine on loopback. No other network access exists here.
 */
type AnyOp = OpName | HostOpName;
type Payload<K extends AnyOp> = K extends OpName
  ? OpPayload<K>
  : K extends HostOpName
    ? HostOpPayload<K>
    : never;
type Result<K extends AnyOp> = K extends OpName
  ? OpResult<K>
  : K extends HostOpName
    ? HostOpResult<K>
    : never;

const BRIDGE_URL =
  (import.meta.env["VITE_CASP_BRIDGE_URL"] as string | undefined) ??
  "http://127.0.0.1:4310/invoke";

async function rawInvoke(op: string, payload: unknown): Promise<unknown> {
  if (window.casp) return window.casp.invoke(op, payload);
  const res = await fetch(BRIDGE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ op, payload }),
  });
  return res.json();
}

export class CaspError extends Error {
  readonly failure: EngineFailure;
  constructor(failure: EngineFailure) {
    super(failure.messageEn);
    this.name = "CaspError";
    this.failure = failure;
  }
}

/** Returns the result envelope; never throws for engine failures. */
export function invoke<K extends AnyOp>(
  op: K,
  payload?: Payload<K>,
): Promise<EngineResult<Result<K>>> {
  return rawInvoke(op, payload) as Promise<EngineResult<Result<K>>>;
}

/** Unwraps or throws CaspError. Use inside effects/mutations. */
export async function call<K extends AnyOp>(
  op: K,
  payload?: Payload<K>,
): Promise<Result<K>> {
  const res = await invoke(op, payload);
  if (res.ok) return res.data;
  throw new CaspError(res);
}

export function onEvent(handler: (msg: HostEvent) => void): () => void {
  if (window.casp) return window.casp.on((m) => handler(m as HostEvent));
  return () => undefined;
}

export const isElectron = typeof window !== "undefined" && Boolean(window.casp);
export const platform: string =
  (typeof window !== "undefined" && window.casp?.platform) || "browser";

export function failureMessage(
  f: EngineFailure,
  locale: "hy" | "ru" | "en",
): string {
  if (f.code === "INTERNAL" && f.detail && /^[A-Z_]{3,60}$/.test(f.detail)) {
    const copy: Record<string, string> = { en, hy, ru }[locale];
    const label =
      copy[`workspace.error.${f.detail}`] ?? copy[`ai.error.${f.detail}`];
    if (label) return label;
  }
  return locale === "hy"
    ? f.messageHy
    : locale === "ru"
      ? f.messageRu
      : f.messageEn;
}

/** The sentence for the active language. Engine failures carry all three. */
export function errorText(err: unknown, locale: string): string {
  const lang = locale === "hy" || locale === "ru" ? locale : "en";
  if (err instanceof CaspError) return failureMessage(err.failure, lang);
  return err instanceof Error ? err.message : String(err);
}
