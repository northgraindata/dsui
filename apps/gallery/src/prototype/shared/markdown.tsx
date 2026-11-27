// biome-ignore-all lint/suspicious/noArrayIndexKey: the text never reorders
import type { ReactNode } from "react";
/** Enough Markdown for a README or a doc block: headings, lists, code, bold. No raw HTML. */
export function Markdown({
  text,
  code,
}: {
  text: string;
  /** Draws a name in backticks, such as a link to what it names. */
  code?: (name: string) => ReactNode;
}) {
  const inline = (line: string) =>
    line.split(/(\*\*[^*]+\*\*|`[^`\n]+`)/).map((part, index) => {
      if (part.startsWith("**"))
        return <strong key={index}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("`")) {
        const name = part.slice(1, -1);
        const drawn = code?.(name);
        return drawn ? (
          <span key={index}>{drawn}</span>
        ) : (
          <code key={index}>{name}</code>
        );
      }
      return part;
    });
  const blocks = text.split(/```/);
  return (
    <div className="ax-markdown">
      {blocks.map((block, index) =>
        index % 2 ? (
          <pre key={index}>{block.trim()}</pre>
        ) : (
          <div key={index}>
            {block
              .trim()
              .split(/\n{2,}/)
              .map((part) => {
                if (part.startsWith("## "))
                  return <h3 key={part}>{part.slice(3)}</h3>;
                if (part.startsWith("# "))
                  return <h2 key={part}>{part.slice(2)}</h2>;
                if (part.startsWith("- "))
                  return (
                    <ul key={part}>
                      {part.split("\n").map((line) => (
                        <li key={line}>{inline(line.slice(2))}</li>
                      ))}
                    </ul>
                  );
                return <p key={part}>{inline(part)}</p>;
              })}
          </div>
        ),
      )}
    </div>
  );
}
