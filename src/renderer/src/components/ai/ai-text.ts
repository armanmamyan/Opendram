import {
  aiDriver,
  type AiProvider,
  type AiProviderConfig,
} from "../../../../shared/ai";
import { CaspError, errorText } from "../../lib/casp";

type T = (key: string, vars?: Record<string, string | number>) => string;

/** The sentence for a failed AI op, with the tool's own words after it. */
export function aiErrorText(err: unknown, locale: string): string {
  const field = err instanceof CaspError ? err.failure.field : null;
  return field
    ? `${errorText(err, locale)} (${field})`
    : errorText(err, locale);
}

/** The user said no in the system dialog: nothing went wrong. */
export function wasDeclined(err: unknown): boolean {
  return err instanceof CaspError && err.failure.detail === "NOT_CONFIRMED";
}

/** A stored failure is either one of our codes or the tool's own words. */
export function aiDetail(detail: string | null, t: T): string | null {
  return detail && /^[A-Z_]{3,60}$/.test(detail)
    ? t(`ai.error.${detail}`)
    : detail;
}

/** "ChatGPT Plus subscription", or null when the tool names no plan. */
export function planText(provider: AiProvider, t: T): string | null {
  const account = provider.status.account;
  if (!account) return null;
  if (account.apiKey) return t("ai.status.apiKey");
  if (!account.plan) return null;
  // Some tools send a whole phrase instead of a plan name.
  if (/\s/.test(account.plan)) return account.plan;
  const plan = account.plan.replace(/_/g, " ");
  return t("ai.plan", {
    account: aiDriver(provider.driver).account,
    plan: plan.charAt(0).toUpperCase() + plan.slice(1),
  });
}

export type StatusTone = "ok" | "bad" | "idle";

/** One line for the list: state, then plan. */
export function statusText(
  provider: AiProvider,
  t: T,
): { tone: StatusTone; text: string } {
  if (!provider.enabled) return { tone: "idle", text: t("ai.status.off") };
  const { state, account } = provider.status;
  switch (state) {
    case "ready": {
      const words = t(account ? "ai.status.authenticated" : "ai.status.ready");
      const plan = planText(provider, t);
      return { tone: "ok", text: plan ? `${words} · ${plan}` : words };
    }
    case "signedOut":
      return { tone: "bad", text: t("ai.status.signedOut") };
    case "missing":
      return { tone: "bad", text: t("ai.status.missing") };
    case "error":
      return { tone: "bad", text: t("ai.status.error") };
    default:
      return { tone: "idle", text: t("ai.providers.checking") };
  }
}

/** Settings alone, without status: what a save sends back. */
export function configOf(provider: AiProvider): AiProviderConfig {
  const { status: _status, signIn: _signIn, ...config } = provider;
  return config;
}
