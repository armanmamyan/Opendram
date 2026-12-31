import { existsSync } from "node:fs";
import path from "node:path";
import type { AiDriverId } from "../../shared/ai.ts";

/**
 * Files inside a folder that make these tools start programs (MCP servers,
 * hooks, plugins). A vault can come from someone else, and unlike Codex,
 * Claude, OpenCode and Pi these tools have no switch to ignore them.
 */
const RUNS_PROGRAMS: Partial<Record<AiDriverId, string[]>> = {
  cursor: [".cursor/mcp.json", ".cursor/hooks.json", ".mcp.json"],
  grok: [
    ".grok",
    ".mcp.json",
    ".cursor/mcp.json",
    ".cursor/hooks.json",
    ".claude/settings.json",
    ".claude/settings.local.json",
  ],
  antigravity: [
    ".gemini",
    ".antigravity",
    ".agent/mcp_config.json",
    ".agents/mcp_config.json",
    ".agents/hooks.json",
    ".mcp.json",
  ],
  muse: [
    ".muse",
    ".mcp.json",
    ".claude/settings.json",
    ".claude/settings.local.json",
  ],
};

/** First such file in the vault, or null when the tool may start there. */
export function unsafeToolConfig(
  driver: AiDriverId,
  folder: string,
): string | null {
  return (
    RUNS_PROGRAMS[driver]?.find((file) =>
      existsSync(path.join(folder, file)),
    ) ?? null
  );
}
