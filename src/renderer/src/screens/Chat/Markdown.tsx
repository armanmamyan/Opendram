import { memo } from "react";
import { MarkdownInline } from "./MarkdownInline";
import { parseBlocks } from "./markdown";

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return (
    <div className="chat-markdown">
      {parseBlocks(text).map((block, i) => {
        switch (block.type) {
          case "heading":
            return (
              // The page already owns h1 and h2.
              <p
                key={i}
                role="heading"
                aria-level={Math.min(block.level + 2, 6)}
              >
                <MarkdownInline text={block.text} />
              </p>
            );
          case "code":
            return (
              <pre key={i} tabIndex={0}>
                <code>{block.text}</code>
              </pre>
            );
          case "quote":
            return (
              <blockquote key={i}>
                <MarkdownInline text={block.text} />
              </blockquote>
            );
          case "rule":
            return <hr key={i} />;
          case "list": {
            const List = block.ordered ? "ol" : "ul";
            return (
              <List key={i} start={block.ordered ? block.start : undefined}>
                {block.items.map((item, n) => (
                  <li
                    key={n}
                    // Nested items keep their bullet but not their number.
                    style={
                      item.depth
                        ? {
                            marginLeft: `${item.depth * 1.25}rem`,
                            listStyleType: "disc",
                            counterIncrement: "list-item 0",
                          }
                        : undefined
                    }
                  >
                    <MarkdownInline text={item.text} />
                  </li>
                ))}
              </List>
            );
          }
          case "table":
            return (
              <div key={i} className="overflow-x-auto" tabIndex={0}>
                <table>
                  <thead>
                    <tr>
                      {block.head.map((cell, n) => (
                        <th key={n} scope="col">
                          <MarkdownInline text={cell} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, r) => (
                      <tr key={r}>
                        {block.head.map((_, n) => (
                          <td key={n}>
                            <MarkdownInline text={row[n] ?? ""} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={i}>
                <MarkdownInline text={block.text} />
              </p>
            );
        }
      })}
    </div>
  );
});
