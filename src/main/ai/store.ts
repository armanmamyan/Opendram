import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  AI_INSTANCE_ID,
  isAiDriver,
  newProvider,
  type AiEnvVar,
  type AiProviderConfig,
} from "../../shared/ai.ts";
import { AiError } from "./errors.ts";
import { isAllowedEnvName, splitArgs } from "./launch.ts";

/** OS encryption (Electron safeStorage), passed in so tests need no Electron. */
export interface SecretBox {
  available: () => boolean;
  encrypt: (text: string) => Buffer;
  decrypt: (data: Buffer) => string;
}

export function writeAtomic(file: string, data: string | Buffer): void {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, file);
}

const text = (v: unknown, max: number, field: string): string => {
  if (typeof v !== "string") return "";
  const t = v.trim();
  // eslint-disable-next-line no-control-regex
  if (t.length > max || /[\u0000-\u001f]/.test(t))
    throw new AiError("BAD_PROVIDER", field);
  return t;
};

/** Checks everything the renderer sends before it is stored or run. */
export function cleanConfig(raw: AiProviderConfig): AiProviderConfig {
  if (!raw || typeof raw !== "object" || !isAiDriver(raw.driver))
    throw new AiError("BAD_PROVIDER", "driver");
  if (typeof raw.id !== "string" || !AI_INSTANCE_ID.test(raw.id))
    throw new AiError("BAD_INSTANCE_ID");
  const launchArgs = text(raw.launchArgs, 2000, "launchArgs");
  splitArgs(launchArgs);
  const names = new Set<string>();
  const env = (Array.isArray(raw.env) ? raw.env : []).map((v): AiEnvVar => {
    const name = typeof v?.name === "string" ? v.name.trim() : "";
    if (!isAllowedEnvName(name)) throw new AiError("BAD_ENV_NAME", name);
    if (names.has(name)) throw new AiError("DUPLICATE_ENV_NAME", name);
    names.add(name);
    const value = typeof v.value === "string" ? v.value : null;
    if (value !== null && (value.length > 16_000 || value.includes("\0")))
      throw new AiError("BAD_PROVIDER", name);
    return { name, value, secret: v.secret !== false };
  });
  return {
    id: raw.id,
    driver: raw.driver,
    label: text(raw.label, 80, "label") || raw.id,
    accent:
      typeof raw.accent === "string" && /^#[0-9a-f]{6}$/i.test(raw.accent)
        ? raw.accent
        : null,
    enabled: raw.enabled !== false,
    binaryPath: text(raw.binaryPath, 1024, "binaryPath"),
    homePath: text(raw.homePath, 1024, "homePath"),
    shadowHomePath: text(raw.shadowHomePath, 1024, "shadowHomePath"),
    launchArgs,
    env,
  };
}

type SecretMap = Record<string, Record<string, string>>;

/** Providers in plain JSON; secret variables encrypted in a second file. */
export class ProviderStore {
  private readonly file: string;
  private readonly secretFile: string;
  private readonly box: SecretBox;
  private items: AiProviderConfig[];

  constructor(folder: string, box: SecretBox) {
    this.file = path.join(folder, "ai-providers.json");
    this.secretFile = path.join(folder, "ai-secrets.bin");
    this.box = box;
    this.items = this.load();
  }

  private load(): AiProviderConfig[] {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(this.file, "utf8"));
    } catch {
      // First run: the tools most people already have.
      return [
        newProvider("codex", "codex"),
        newProvider("claude", "claude"),
        newProvider("cursor", "cursor"),
      ];
    }
    const list = (raw as { providers?: unknown }).providers;
    if (!Array.isArray(list)) return [];
    return list.flatMap((entry) => {
      try {
        return [cleanConfig(entry as AiProviderConfig)];
      } catch {
        return [];
      }
    });
  }

  private secrets(): SecretMap {
    if (!this.box.available()) return {};
    try {
      return JSON.parse(
        this.box.decrypt(readFileSync(this.secretFile)),
      ) as SecretMap;
    } catch {
      return {};
    }
  }

  private write(items: AiProviderConfig[], secrets: SecretMap | null): void {
    if (secrets)
      writeAtomic(this.secretFile, this.box.encrypt(JSON.stringify(secrets)));
    writeAtomic(this.file, JSON.stringify({ providers: items }, null, 2));
    this.items = items;
  }

  /** Without secret values: this is what the renderer sees. */
  list(): AiProviderConfig[] {
    return structuredClone(this.items);
  }

  get(id: string): AiProviderConfig | null {
    return structuredClone(this.items.find((p) => p.id === id) ?? null);
  }

  /** Every variable with its value, for starting the tool. */
  env(id: string): Record<string, string> {
    const config = this.items.find((p) => p.id === id);
    if (!config) return {};
    const kept = config.env.some((v) => v.secret)
      ? (this.secrets()[id] ?? {})
      : {};
    return Object.fromEntries(
      config.env.flatMap((v) => {
        const value = v.secret ? kept[v.name] : v.value;
        return value ? [[v.name, value]] : [];
      }),
    );
  }

  save(raw: AiProviderConfig, create: boolean): AiProviderConfig {
    const next = cleanConfig(raw);
    const same = (p: AiProviderConfig) =>
      p.id.toLowerCase() === next.id.toLowerCase();
    const before = this.items.find((p) => p.id === next.id);
    if (create ? this.items.some(same) : !before)
      throw new AiError(create ? "INSTANCE_ID_TAKEN" : "NO_PROVIDER");

    const secrets = this.secrets();
    const old = secrets[next.id] ?? {};
    const kept: Record<string, string> = {};
    for (const v of next.env) {
      if (!v.secret) {
        // A value once hidden is never shown again; it must be typed anew.
        v.value ??= "";
        continue;
      }
      const value = v.value ?? old[v.name];
      if (value) kept[v.name] = value;
      // null tells the renderer a value is stored, "" that there is none.
      v.value = value ? null : "";
    }
    const changed = JSON.stringify(kept) !== JSON.stringify(old);
    if (changed && Object.keys(kept).length && !this.box.available())
      throw new AiError("NO_KEYCHAIN");
    if (changed) secrets[next.id] = kept;
    this.write(
      before
        ? this.items.map((p) => (p.id === next.id ? next : p))
        : [...this.items, next],
      changed && this.box.available() ? secrets : null,
    );
    return structuredClone(next);
  }

  remove(id: string): void {
    const secrets = this.secrets();
    const had = id in secrets;
    delete secrets[id];
    this.write(
      this.items.filter((p) => p.id !== id),
      had ? secrets : null,
    );
  }
}
