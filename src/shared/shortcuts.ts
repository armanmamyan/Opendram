/** Portable shortcuts: Mod is Command on macOS and Control on Windows/Linux. */
export const shortcutDefaults = {
  palette: "Mod+K",
  "record.new": "Mod+N",
  "subject.new": "Mod+Shift+N",
  "vault.open": "Mod+O",
  "vault.close": "Mod+Shift+W",
  settings: "Mod+Comma",
  "nav.users": "Mod+1",
  "nav.wallets": "Mod+2",
  "nav.transactions": "Mod+3",
  "nav.cases": "Mod+4",
} as const;
export type ShortcutAction = keyof typeof shortcutDefaults;
export type ShortcutOverrides = Partial<Record<ShortcutAction, string | null>>;
export const shortcutActions = Object.keys(
  shortcutDefaults,
) as ShortcutAction[];
const reserved = new Set([
  "Mod+A",
  "Mod+C",
  "Mod+V",
  "Mod+X",
  "Mod+Z",
  "Mod+Y",
  "Mod+Q",
  "Mod+W",
  "Mod+H",
  "Mod+M",
  "Mod+R",
  "Mod+0",
  "Mod+Shift+Z",
  "Mod+Shift+V",
  "Mod+Shift+Q",
  "Mod+Shift+H",
  "Mod+Shift+M",
  "Mod+Shift+R",
  "Mod+Shift+I",
  "Mod+Shift+J",
]);
export function shortcutProblem(value: unknown): "invalid" | "reserved" | null {
  if (value === null) return null;
  if (
    typeof value !== "string" ||
    !/^Mod\+(Shift\+)?([A-Z0-9]|Comma)$/.test(value)
  )
    return "invalid";
  return reserved.has(value) ? "reserved" : null;
}
export function resolveShortcuts(
  overrides?: ShortcutOverrides | null,
): Record<ShortcutAction, string | null> {
  return Object.fromEntries(
    shortcutActions.map((action) => {
      const value = overrides?.[action];
      return [
        action,
        value !== undefined && !shortcutProblem(value)
          ? value
          : shortcutDefaults[action],
      ];
    }),
  ) as Record<ShortcutAction, string | null>;
}
export function validateShortcuts(
  value: unknown,
): asserts value is ShortcutOverrides {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid shortcuts");
  for (const [action, binding] of Object.entries(value)) {
    if (
      !shortcutActions.includes(action as ShortcutAction) ||
      shortcutProblem(binding)
    )
      throw new Error("Invalid shortcut");
  }
  const bindings = Object.values(
    resolveShortcuts(value as ShortcutOverrides),
  ).filter((v) => v !== null);
  if (new Set(bindings).size !== bindings.length)
    throw new Error("Duplicate shortcuts");
}
interface KeyEvent {
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}
export function shortcutFromEvent(
  event: KeyEvent,
  platform: string,
): string | null {
  const mac = platform === "darwin";
  if (
    !(mac
      ? event.metaKey && !event.ctrlKey
      : event.ctrlKey && !event.metaKey) ||
    event.altKey
  )
    return null;
  const key = /^(Key[A-Z]|Digit[0-9]|Comma)$/.test(event.code)
    ? event.code.replace(/^(Key|Digit)/, "")
    : null;
  return key ? `Mod+${event.shiftKey ? "Shift+" : ""}${key}` : null;
}
export function formatShortcut(value: string | null, platform: string): string {
  if (!value) return "";
  return value
    .replace("Mod", platform === "darwin" ? "⌘" : "Ctrl")
    .replace("Shift", platform === "darwin" ? "⇧" : "Shift")
    .replace("Comma", ",")
    .split("+")
    .join(" ");
}
export function shortcutAccelerator(value: string | null): string | undefined {
  return value?.replace("Mod", "CmdOrCtrl").replace("Comma", ",") ?? undefined;
}
