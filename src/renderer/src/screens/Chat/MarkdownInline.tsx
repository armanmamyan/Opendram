import { call } from "../../lib/casp";
import { parseInline } from "./markdown";

/** Text with code, emphasis and links. Links open in the user's browser. */
export function MarkdownInline({ text }: { text: string }) {
  return parseInline(text).map((part, i) => {
    switch (part.type) {
      case "code":
        return (
          <code key={i} className="bg-muted rounded px-1 py-0.5 text-[0.9em]">
            {part.text}
          </code>
        );
      case "strong":
        return (
          <strong key={i} className="font-semibold">
            <MarkdownInline text={part.text} />
          </strong>
        );
      case "em":
        return <em key={i}>{part.text}</em>;
      case "link":
        return (
          <a
            key={i}
            href={part.url}
            // The real address shows even when the text says something else.
            title={part.url}
            className="underline underline-offset-2"
            onClick={(e) => {
              e.preventDefault();
              void call("host.openExternal", { url: part.url });
            }}
          >
            {part.text}
          </a>
        );
      default:
        return part.text;
    }
  });
}
