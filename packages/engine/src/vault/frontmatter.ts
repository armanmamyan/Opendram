import YAML from "yaml";

/**
 * Markdown with a YAML frontmatter block. We write it ourselves (no
 * gray-matter) so the output is stable and agents editing the body never
 * disturb the frontmatter layout.
 */
export interface Frontmatter<T = Record<string, unknown>> {
  data: T;
  body: string;
}

export function parseFrontmatter<T = Record<string, unknown>>(
  text: string,
): Frontmatter<T> {
  const normalized = text.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { data: {} as T, body: normalized };
  }
  const end = normalized.indexOf("\n---", 4);
  if (end < 0) return { data: {} as T, body: normalized };
  const yamlText = normalized.slice(4, end);
  const afterFence = normalized.indexOf("\n", end + 1);
  const body = afterFence < 0 ? "" : normalized.slice(afterFence + 1);
  const data = (YAML.parse(yamlText) ?? {}) as T;
  return { data, body: body.replace(/^\n/, "") };
}

export function stringifyFrontmatter(
  data: Record<string, unknown>,
  body: string,
): string {
  const yamlText = YAML.stringify(data, {
    lineWidth: 0,
    defaultStringType: "PLAIN",
    defaultKeyType: "PLAIN",
  });
  const trimmedBody = body.replace(/\s+$/, "");
  return `---\n${yamlText}---\n\n${trimmedBody}${trimmedBody ? "\n" : ""}`;
}

export function parseYaml<T>(text: string): T {
  return (YAML.parse(text) ?? {}) as T;
}

export function stringifyYaml(data: unknown): string {
  return YAML.stringify(data, { lineWidth: 0 });
}
