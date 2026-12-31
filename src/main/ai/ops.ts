import type { AiOps } from "../../shared/ai.ts";
import { aiDriver } from "../../shared/ai.ts";
import type { ChatManager } from "./chats.ts";
import { AiError } from "./errors.ts";
import type { ProviderManager } from "./providers.ts";

export interface AiHost {
  providers: ProviderManager;
  chats: ChatManager;
  openUrl: (url: string) => Promise<void>;
}

export const isAiOp = (op: string): op is keyof AiOps => op.startsWith("ai.");

/** Answers every `ai.*` op. Payloads come from the page: trust no shape. */
export async function handleAiOp(
  op: keyof AiOps,
  raw: unknown,
  { providers, chats, openUrl }: AiHost,
): Promise<unknown> {
  const payload = (raw && typeof raw === "object" ? raw : {}) as never;
  const as = <K extends keyof AiOps>(): AiOps[K]["payload"] => payload;
  switch (op) {
    case "ai.providers.list":
      return providers.list();
    case "ai.providers.save": {
      const p = as<typeof op>();
      if (!p.provider) throw new AiError("BAD_PROVIDER");
      return providers.save(p.provider, p.create === true);
    }
    case "ai.providers.remove":
      return providers.remove(as<typeof op>().id);
    case "ai.providers.refresh":
      return providers.refresh((as<typeof op>() as { id?: string }).id);
    case "ai.auth.start":
      return providers.startSignIn(as<typeof op>().id);
    case "ai.auth.code": {
      const p = as<typeof op>();
      return providers.submitCode(p.id, p.code);
    }
    case "ai.auth.cancel":
      return providers.cancelSignIn(as<typeof op>().id);
    case "ai.auth.open":
      return providers.openSignIn(as<typeof op>().id);
    case "ai.auth.apiKey": {
      const p = as<typeof op>();
      return providers.useApiKey(p.id, p.key);
    }
    case "ai.auth.signOut":
      return providers.signOut(as<typeof op>().id);
    case "ai.install":
      await openUrl(aiDriver(as<typeof op>().driver).installUrl);
      return { ok: true };
    case "ai.chats.list":
      return chats.list();
    case "ai.chats.get":
      return chats.get(as<typeof op>().id);
    case "ai.chats.send": {
      const p = as<typeof op>();
      return chats.send(p.id ?? null, p.text, p.options);
    }
    case "ai.chats.stop":
      return chats.stop(as<typeof op>().id);
    case "ai.chats.decide": {
      const p = as<typeof op>();
      return chats.decide(p.id, p.itemId, p.decision);
    }
    case "ai.chats.rename": {
      const p = as<typeof op>();
      return chats.rename(p.id, p.title);
    }
    case "ai.chats.remove":
      return chats.remove(as<typeof op>().id);
    default:
      throw new AiError("UNKNOWN_AI_OP");
  }
}
