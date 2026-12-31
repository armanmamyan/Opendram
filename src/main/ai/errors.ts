/** An AI failure with a stable code; the sentence is `ai.error.<code>`. */
export class AiError extends Error {
  readonly code: string;
  /** The tool's own words, shown under the sentence. */
  readonly detail: string;

  constructor(code: string, detail = "") {
    super(detail ? `${code}: ${detail}` : code);
    this.name = "AiError";
    this.code = code;
    this.detail = detail;
  }
}

const ANSI =
  // eslint-disable-next-line no-control-regex
  /\u001b(?:\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\[[0-9;?]*[ -/]*[@-~])/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

/** Last lines of a tool's output, without colours or control characters. */
export function plainText(raw: string, max = 600): string {
  const text = raw.replace(ANSI, "").replace(CONTROL, "").trim();
  return text.length > max ? `…${text.slice(-max)}` : text;
}
