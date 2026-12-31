import {
  AI_ACCESS,
  type AiChatOptions,
  type AiProvider,
} from "../../../../shared/ai";

const KEY = "opendram.chat.options";

/** The choices made last time, checked against what exists now. */
export function startingOptions(providers: AiProvider[]): AiChatOptions {
  let saved: Partial<AiChatOptions> = {};
  try {
    saved = JSON.parse(
      globalThis.localStorage?.getItem(KEY) ?? "{}",
    ) as Partial<AiChatOptions>;
  } catch {
    // Unreadable: start with the defaults.
  }
  const usable = providers.filter((p) => p.enabled);
  const provider =
    usable.find((p) => p.id === saved.providerId) ??
    usable.find((p) => p.status.state === "ready") ??
    usable[0];
  const same = provider?.id === saved.providerId;
  return {
    providerId: provider?.id ?? "",
    model: same ? (saved.model ?? null) : null,
    effort: same ? (saved.effort ?? null) : null,
    access: AI_ACCESS.find((a) => a === saved.access) ?? "ask",
  };
}

export function rememberOptions(options: AiChatOptions): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(options));
  } catch {
    // Private mode or full storage: the choice lasts until the app closes.
  }
}
