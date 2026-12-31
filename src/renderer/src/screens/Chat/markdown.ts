/**
 * The small part of Markdown chat answers use. It produces plain data that
 * React renders as text, so nothing in an answer can become HTML.
 */
export type Inline =
  | { type: "text" | "code" | "strong" | "em"; text: string }
  | { type: "link"; text: string; url: string };

export type Block =
  | { type: "paragraph"; text: string }
  | { type: "heading"; level: number; text: string }
  | { type: "code"; text: string }
  | { type: "quote"; text: string }
  | { type: "rule" }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "table"; head: string[]; rows: string[][] };

export interface ListItem {
  depth: number;
  text: string;
}

const LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\||(?<!\\)\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim().replace(/\\\|/g, "|"));
}

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length)
      blocks.push({ type: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const fence = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      flush();
      const body: string[] = [];
      i += 1;
      // An unfinished fence is an answer still streaming.
      while (i < lines.length && !lines[i]!.trim().startsWith(fence)) {
        body.push(lines[i]!);
        i += 1;
      }
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    const heading = /^ {0,3}(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (heading) {
      flush();
      blocks.push({
        type: "heading",
        level: heading[1]!.length,
        text: heading[2]!,
      });
      continue;
    }
    if (RULE.test(line)) {
      flush();
      blocks.push({ type: "rule" });
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const quoted: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) {
        quoted.push(lines[i]!.replace(/^\s*>\s?/, ""));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: "quote", text: quoted.join("\n") });
      continue;
    }
    if (line.includes("|") && TABLE_RULE.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      if (head.length > 1 || line.trim().startsWith("|")) {
        flush();
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length && lines[i]!.includes("|")) {
          rows.push(cells(lines[i]!));
          i += 1;
        }
        i -= 1;
        blocks.push({ type: "table", head, rows });
        continue;
      }
    }
    const item = LIST.exec(line);
    if (item) {
      flush();
      const ordered = /\d/.test(item[2]!);
      const items: ListItem[] = [];
      while (i < lines.length) {
        const next = LIST.exec(lines[i]!);
        if (next) {
          const depth = Math.min(Math.floor(next[1]!.length / 2), 4);
          if (depth === 0 && /\d/.test(next[2]!) !== ordered) break;
          items.push({ depth, text: next[3]! });
        } else if (/^\s+\S/.test(lines[i]!) && items.length) {
          items.at(-1)!.text += `\n${lines[i]!.trim()}`;
        } else if (
          // One blank line between items keeps the list together.
          !lines[i]!.trim() &&
          LIST.test(lines[i + 1] ?? "")
        ) {
          // Nothing to add.
        } else break;
        i += 1;
      }
      i -= 1;
      blocks.push({
        type: "list",
        ordered,
        start: ordered ? parseInt(item[2]!, 10) : 1,
        items,
      });
      continue;
    }
    paragraph.push(line);
  }
  flush();
  return blocks;
}

const INLINE =
  /(`+)([^`]|[^`][^]*?[^`])\1(?!`)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^\s*](?:[^]*?[^\s*])?)\*\*|(?<![\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])|(?<!\w)_([^\s_](?:[^_\n]*[^\s_])?)_(?!\w)|(https?:\/\/[^\s<>()\]"'`*]+[^\s<>()\]"'`*.,;:!?])/g;

export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of source.matchAll(INLINE)) {
    if (m.index > at)
      out.push({ type: "text", text: source.slice(at, m.index) });
    if (m[2] !== undefined) out.push({ type: "code", text: m[2] });
    else if (m[4]) out.push({ type: "link", text: m[3]!, url: m[4] });
    else if (m[5]) out.push({ type: "strong", text: m[5] });
    else if (m[6] ?? m[7]) out.push({ type: "em", text: (m[6] ?? m[7])! });
    else if (m[8]) out.push({ type: "link", text: m[8], url: m[8] });
    at = m.index + m[0].length;
  }
  if (at < source.length) out.push({ type: "text", text: source.slice(at) });
  return out;
}
