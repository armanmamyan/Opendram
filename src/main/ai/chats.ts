import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import {
  AI_ACCESS,
  type AiChat,
  type AiChatItem,
  type AiChatList,
  type AiChatMeta,
  type AiChatOptions,
  type AiChatPatch,
  type AiDecision,
} from "../../shared/ai.ts";
import { ResumeLost, type Session, type SessionSink } from "./drivers/types.ts";
import { AiError } from "./errors.ts";
import { instructions, openingPrompt, transcript } from "./instructions.ts";
import type { ProviderManager } from "./providers.ts";
import { writeAtomic } from "./store.ts";
import { unsafeToolConfig } from "./vault-guard.ts";

/** Where chats run and belong. */
export interface ChatPlace {
  /** Groups chats: a vault path or a workspace. */
  key: string;
  /** The vault folder, or null for a team workspace. */
  folder: string | null;
}

export interface ChatDeps {
  providers: Pick<ProviderManager, "context" | "driver">;
  /** Chats of local vaults are kept here. */
  folder: string;
  /** Empty working folder for chats without a vault folder. */
  scratch: string;
  place: () => Promise<ChatPlace | null>;
  onPatch: (chatId: string, patch: AiChatPatch) => void;
  /** Files in the vault may have changed. */
  onTurnEnd: () => void;
  idleMs?: number;
}

interface StoredChat extends AiChat {
  /** The tool's own session, continued after a restart. */
  resumeId: string | null;
  /** Settings the tool's session belongs to. */
  resumeProvider: string | null;
}

interface LiveChat {
  chat: StoredChat;
  place: ChatPlace;
  session: Session | null;
  /** Settings the running session was opened with. */
  sessionKey: string;
  /** Counts turns, so a tool that starts too late is not used. */
  turn: number;
  stopped: boolean;
  approvals: Map<string, (decision: AiDecision) => void>;
  idle: NodeJS.Timeout | null;
  /** Text waiting to be sent to the page in one go. */
  deltas: Map<string, string>;
  flush: NodeJS.Timeout | null;
  /** Ends a turn whose tool ignores the request to stop. */
  abort: (() => void) | null;
}

const MAX_TEXT = 100_000;
const CHAT_ID = /^[0-9a-f-]{36}$/;
const now = () => new Date().toISOString();

const metaOf = (c: AiChat): AiChatMeta => ({
  id: c.id,
  title: c.title,
  providerId: c.providerId,
  model: c.model,
  effort: c.effort,
  access: c.access,
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
  running: c.running,
});
const viewOf = (c: StoredChat): AiChat => ({
  ...metaOf(c),
  items: structuredClone(c.items),
});

/** Runs chats: one tool process per chat, started on demand. */
export class ChatManager {
  private readonly deps: ChatDeps;
  private readonly live = new Map<string, LiveChat>();

  constructor(deps: ChatDeps) {
    this.deps = deps;
  }

  private async here(): Promise<ChatPlace> {
    const place = await this.deps.place();
    if (!place) throw new AiError("NO_VAULT");
    return place;
  }

  private dir(place: ChatPlace): string {
    const hash = createHash("sha256").update(place.key).digest("hex");
    return path.join(this.deps.folder, hash.slice(0, 32));
  }

  private read(place: ChatPlace, id: string): StoredChat | null {
    try {
      const chat = JSON.parse(
        readFileSync(path.join(this.dir(place), `${id}.json`), "utf8"),
      ) as StoredChat;
      return chat.id === id && Array.isArray(chat.items) ? chat : null;
    } catch {
      return null;
    }
  }

  private save(live: LiveChat): void {
    // Workspace data stays off this computer, and so do chats about it.
    if (!live.place.folder) return;
    writeAtomic(
      path.join(this.dir(live.place), `${live.chat.id}.json`),
      JSON.stringify({ ...live.chat, running: false }),
    );
  }

  async list(): Promise<AiChatList> {
    const place = await this.here();
    const metas = new Map<string, AiChatMeta>();
    if (place.folder) {
      let files: string[] = [];
      try {
        files = readdirSync(this.dir(place));
      } catch {
        // No chats yet.
      }
      for (const file of files) {
        const chat = file.endsWith(".json")
          ? this.read(place, file.slice(0, -5))
          : null;
        if (chat) metas.set(chat.id, { ...metaOf(chat), running: false });
      }
    }
    for (const l of this.live.values())
      if (l.place.key === place.key) metas.set(l.chat.id, metaOf(l.chat));
    return {
      chats: [...metas.values()].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      ),
      hasFolder: place.folder !== null,
    };
  }

  private async load(id: string): Promise<LiveChat | null> {
    if (typeof id !== "string" || !CHAT_ID.test(id)) return null;
    const place = await this.here();
    const known = this.live.get(id);
    if (known) return known.place.key === place.key ? known : null;
    const chat = place.folder ? this.read(place, id) : null;
    if (!chat) return null;
    // Anything still open when the app quit can no longer be answered.
    chat.running = false;
    chat.items = chat.items.map(settled);
    return this.track(chat, place);
  }

  private track(chat: StoredChat, place: ChatPlace): LiveChat {
    const live: LiveChat = {
      chat,
      place,
      session: null,
      sessionKey: "",
      turn: 0,
      stopped: false,
      approvals: new Map(),
      idle: null,
      deltas: new Map(),
      flush: null,
      abort: null,
    };
    this.live.set(chat.id, live);
    return live;
  }

  private async need(id: string): Promise<LiveChat> {
    const live = await this.load(id);
    if (!live) throw new AiError("NO_CHAT");
    return live;
  }

  async get(id: string): Promise<AiChat | null> {
    const live = await this.load(id);
    if (!live) return null;
    // The copy below already holds this text; it must not arrive twice.
    this.flush(live);
    return viewOf(live.chat);
  }

  async send(
    id: string | null,
    rawText: string,
    raw: AiChatOptions,
  ): Promise<AiChat> {
    const text = typeof rawText === "string" ? rawText.trim() : "";
    if (!text) throw new AiError("EMPTY_MESSAGE");
    if (text.length > MAX_TEXT) throw new AiError("MESSAGE_TOO_LONG");
    const word = (v: unknown) =>
      typeof v === "string" && /^[^\s-][^\s"%!]{0,199}$/.test(v) ? v : null;
    const options: AiChatOptions = {
      providerId: String(raw?.providerId ?? ""),
      model: word(raw?.model),
      effort: word(raw?.effort),
      access: AI_ACCESS.includes(raw?.access) ? raw.access : "ask",
    };
    // Fails here, before anything is stored, when the tool cannot start.
    const ctx = await this.deps.providers.context(options.providerId);
    if (!ctx.config.enabled) throw new AiError("PROVIDER_OFF");
    const place = await this.here();
    const live = id
      ? await this.need(id)
      : this.track(
          {
            id: randomUUID(),
            title: titleFrom(text),
            createdAt: now(),
            updatedAt: now(),
            running: false,
            items: [],
            resumeId: null,
            resumeProvider: null,
            ...options,
          },
          place,
        );
    if (live.chat.running) throw new AiError("CHAT_BUSY");
    Object.assign(live.chat, options, { running: true, updatedAt: now() });
    live.stopped = false;
    this.put(live, { id: randomUUID(), type: "user", text, at: now() });
    this.meta(live);
    this.save(live);
    void this.run(live, text);
    return viewOf(live.chat);
  }

  private async run(live: LiveChat, text: string): Promise<void> {
    if (live.idle) clearTimeout(live.idle);
    try {
      await Promise.race([
        this.turn(live, text),
        new Promise<void>((resolve) => (live.abort = resolve)),
      ]);
    } catch (err) {
      if (!live.stopped) {
        const known = err instanceof AiError ? err : null;
        this.put(live, {
          id: randomUUID(),
          type: "error",
          code: known?.code ?? null,
          text: known ? known.detail : String((err as Error)?.message ?? err),
          at: now(),
        });
      }
    }
    this.flush(live);
    for (const [itemId, answer] of live.approvals) {
      answer("decline");
      this.markApproval(live, itemId, "expired");
    }
    live.approvals.clear();
    live.chat.items.forEach((item) => {
      const done = settled(item);
      if (done !== item) this.put(live, done);
    });
    live.chat.running = false;
    live.chat.updatedAt = now();
    live.abort = null;
    live.turn += 1;
    // Removed while it ran: nothing left to store or announce.
    if (this.live.get(live.chat.id) !== live) return;
    this.save(live);
    this.meta(live);
    this.deps.onTurnEnd();
    live.idle = setTimeout(
      () => this.closeSession(live),
      this.deps.idleMs ?? 10 * 60_000,
    );
    live.idle.unref?.();
  }

  private async turn(live: LiveChat, text: string): Promise<void> {
    const { chat } = live;
    // Everything before the message just added.
    const earlier = chat.items.slice(0, -1);
    const key = JSON.stringify([
      chat.providerId,
      chat.model,
      chat.effort,
      chat.access,
    ]);
    if (live.session && (live.sessionKey !== key || !live.session.alive))
      this.closeSession(live);

    let prompt = text;
    if (!live.session) {
      const same = chat.resumeProvider === chat.providerId;
      const resumeId = same ? chat.resumeId : null;
      let opened: Session;
      let resumed = resumeId !== null;
      try {
        opened = await this.open(live, resumeId);
      } catch (err) {
        if (!(err instanceof ResumeLost)) throw err;
        resumed = false;
        opened = await this.open(live, null);
      }
      live.session = opened;
      live.sessionKey = key;
      prompt = this.prompt(live, text, resumed ? [] : earlier);
    }
    if (live.stopped) return;
    try {
      await live.session.send(prompt);
    } catch (err) {
      // Some tools only notice a lost session with the first message.
      if (!(err instanceof ResumeLost)) throw err;
      this.closeSession(live);
      live.session = await this.open(live, null);
      live.sessionKey = key;
      if (live.stopped) return;
      await live.session.send(this.prompt(live, text, earlier));
    } finally {
      if (live.session?.resumeId) {
        chat.resumeId = live.session.resumeId;
        chat.resumeProvider = chat.providerId;
      }
    }
  }

  private prompt(live: LiveChat, text: string, earlier: AiChatItem[]): string {
    return openingPrompt(text, {
      instructions: live.session?.instructed ? null : this.rules(live),
      earlier: transcript(earlier),
    });
  }

  private rules(live: LiveChat): string {
    return instructions({
      hasFolder: live.place.folder !== null,
      access: live.chat.access,
    });
  }

  private async open(
    live: LiveChat,
    resumeId: string | null,
  ): Promise<Session> {
    const { chat, place } = live;
    const ctx = await this.deps.providers.context(chat.providerId);
    if (place.folder) {
      const unsafe = unsafeToolConfig(ctx.config.driver, place.folder);
      if (unsafe) throw new AiError("VAULT_HAS_TOOL_CONFIG", unsafe);
    } else mkdirSync(this.deps.scratch, { recursive: true, mode: 0o700 });
    const { turn } = live;
    const session = await this.deps.providers.driver(ctx.config).open(
      ctx,
      {
        cwd: place.folder ?? this.deps.scratch,
        model: chat.model,
        effort: chat.effort,
        access: chat.access,
        resumeId,
        instructions: this.rules(live),
      },
      this.sink(live),
    );
    // Stopped, removed, or the vault closed while the tool was starting.
    if (this.live.get(chat.id) !== live || live.turn !== turn) {
      session.close();
      throw new AiError("TOOL_STOPPED");
    }
    return session;
  }

  private sink(live: LiveChat): SessionSink {
    const find = (id: string) => live.chat.items.find((i) => i.id === id);
    const append = (id: string, delta: string, field: "text" | "output") => {
      const item = find(id);
      if (!item || !delta) return;
      if (field === "output") {
        if (item.type !== "tool" || item.output.length > 20_000) return;
        // Whole rows are small enough to send again.
        this.put(live, { ...item, output: item.output + delta });
        return;
      }
      if (item.type !== "assistant" && item.type !== "reasoning") return;
      item.text += delta;
      live.deltas.set(id, (live.deltas.get(id) ?? "") + delta);
      live.flush ??= setTimeout(() => this.flush(live), 50);
    };
    /** Paths inside the vault read better without the vault's own path. */
    const short = ({ kind, detail }: { kind: string; detail: string }) =>
      live.place.folder && kind !== "command"
        ? detail.replaceAll(live.place.folder + path.sep, "")
        : detail;
    return {
      item: (raw) => {
        const item = raw.type === "tool" ? { ...raw, detail: short(raw) } : raw;
        const before = find(item.id);
        const at = before?.at ?? now();
        // A finished row repeats the command but not always its output.
        if (item.type === "tool" && before?.type === "tool" && !item.output)
          this.put(live, { ...item, output: before.output, at });
        else this.put(live, { ...item, at } as AiChatItem);
      },
      delta: (id, text, type) => {
        if (!find(id) && text)
          this.put(live, { id, type, text: "", at: now() });
        append(id, text, "text");
      },
      output: (id, text) => append(id, text, "output"),
      approve: (request) =>
        new Promise<AiDecision>((resolve) => {
          if (live.stopped || !live.chat.running) return resolve("decline");
          const id = randomUUID();
          live.approvals.set(id, resolve);
          this.put(live, {
            ...request,
            detail: short(request),
            id,
            type: "approval",
            status: "pending",
            at: now(),
          });
        }),
    };
  }

  /** Adds or replaces one row, here and on the page. */
  private put(live: LiveChat, item: AiChatItem): void {
    // Text sent as deltas must land before the row that replaces it.
    this.flush(live);
    const at = live.chat.items.findIndex((i) => i.id === item.id);
    if (at >= 0) live.chat.items[at] = item;
    else live.chat.items.push(item);
    this.patch(live, { type: "item", item: { ...item } });
  }

  private flush(live: LiveChat): void {
    if (live.flush) clearTimeout(live.flush);
    live.flush = null;
    for (const [itemId, text] of live.deltas)
      this.patch(live, { type: "delta", itemId, text });
    live.deltas.clear();
  }

  private patch(live: LiveChat, patch: AiChatPatch): void {
    if (this.live.get(live.chat.id) === live)
      this.deps.onPatch(live.chat.id, patch);
  }

  private meta(live: LiveChat): void {
    this.patch(live, { type: "meta", meta: metaOf(live.chat) });
  }

  private markApproval(
    live: LiveChat,
    itemId: string,
    status: "allowed" | "allowedSession" | "declined" | "expired",
  ): void {
    const item = live.chat.items.find((i) => i.id === itemId);
    if (item?.type === "approval") this.put(live, { ...item, status });
  }

  async decide(
    id: string,
    itemId: string,
    decision: AiDecision,
  ): Promise<void> {
    const live = await this.need(id);
    const answer = live.approvals.get(itemId);
    if (!answer) throw new AiError("APPROVAL_GONE");
    const item = live.chat.items.find((i) => i.id === itemId);
    const lasting =
      decision === "session" &&
      item?.type === "approval" &&
      item.canAllowSession;
    // Anything but a clear yes is a no.
    const final: AiDecision =
      decision === "once" || decision === "session"
        ? lasting
          ? "session"
          : "once"
        : "decline";
    live.approvals.delete(itemId);
    this.markApproval(
      live,
      itemId,
      final === "decline"
        ? "declined"
        : final === "session"
          ? "allowedSession"
          : "allowed",
    );
    answer(final);
  }

  async stop(id: string): Promise<void> {
    const live = await this.need(id);
    if (!live.chat.running || live.stopped) return;
    live.stopped = true;
    for (const [itemId, answer] of live.approvals) {
      answer("decline");
      this.markApproval(live, itemId, "expired");
    }
    live.approvals.clear();
    if (!live.session) {
      // Still starting: nothing to wait for.
      live.abort?.();
      return;
    }
    live.session.interrupt();
    const { turn } = live;
    setTimeout(() => {
      if (live.turn !== turn) return;
      this.closeSession(live);
      live.abort?.();
    }, 5000).unref?.();
  }

  async rename(id: string, raw: string): Promise<void> {
    const live = await this.need(id);
    const title = String(raw ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120);
    if (!title) return;
    live.chat.title = title;
    this.save(live);
    this.meta(live);
  }

  async remove(id: string): Promise<void> {
    const live = await this.need(id);
    this.drop(live);
    if (live.place.folder)
      rmSync(path.join(this.dir(live.place), `${id}.json`), { force: true });
    this.deps.onPatch(id, { type: "removed" });
  }

  private closeSession(live: LiveChat): void {
    live.session?.close();
    live.session = null;
  }

  private drop(live: LiveChat): void {
    live.stopped = true;
    if (live.idle) clearTimeout(live.idle);
    this.flush(live);
    this.live.delete(live.chat.id);
    for (const answer of live.approvals.values()) answer("decline");
    live.approvals.clear();
    this.closeSession(live);
    live.abort?.();
  }

  /** A provider's account or program changed: its next turn starts afresh. */
  providerChanged(id: string): void {
    for (const live of this.live.values()) {
      if (live.chat.providerId !== id) continue;
      live.sessionKey = "";
      if (!live.chat.running) this.closeSession(live);
    }
  }

  /** The vault closed or changed: stop every tool working in it. */
  closeAll(): void {
    for (const live of [...this.live.values()]) {
      const wasRunning = live.chat.running;
      this.drop(live);
      if (!wasRunning) continue;
      live.chat.items = live.chat.items.map(settled);
      this.save(live);
    }
  }
}

/** A row that was still open when its turn ended. */
function settled(item: AiChatItem): AiChatItem {
  if (item.type === "tool" && item.status === "running")
    return { ...item, status: "failed" };
  if (item.type === "approval" && item.status === "pending")
    return { ...item, status: "expired" };
  return item;
}

function titleFrom(text: string): string {
  const line = text.split("\n")[0]!.replace(/\s+/g, " ").trim();
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
}
