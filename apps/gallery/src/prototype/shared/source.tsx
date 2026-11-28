/* Code shown as code. Python uses the SDK's own highlighter. */
import type { ReactNode } from "react";
import { highlightCode } from "../../../../../packages/adapter-sdk/src/components/ui/code-block";
import { sqlTokens } from "../../../../../packages/adapter-sdk/src/components/ui/query-editor/sql-tokens";

function paint(
  source: string,
  pattern: RegExp,
  kind: (token: string, rest: string) => string,
): ReactNode[] {
  const out: ReactNode[] = [];
  let cursor = 0;
  for (const match of source.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) out.push(source.slice(cursor, start));
    out.push(
      <span
        className={`dsui-code-${kind(match[0], source.slice(start + match[0].length))}`}
        key={start}
      >
        {match[0]}
      </span>,
    );
    cursor = start + match[0].length;
  }
  out.push(source.slice(cursor));
  return out;
}

const general =
  /(--[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:SELECT|FROM|WHERE|AND|OR|AS|GROUP|ORDER|BY|DESC|ASC|INTERVAL|JOIN|LEFT|ON|set|echo|aws|true|false|null)\b|\b\d+(?:\.\d+)?\b|^\s*[A-Za-z_][\w-]*(?=:))/gm;

/** SQL colored as the SDK's editor colors it. */
function sql(source: string): ReactNode[] {
  let at = 0;
  return sqlTokens(source).map((token) => {
    const key = at;
    at += token.text.length;
    return token.kind === "plain" ? (
      token.text
    ) : (
      <span className={`dsui-sql-token-${token.kind}`} key={key}>
        {token.text}
      </span>
    );
  });
}

export function highlight(source: string, name: string): ReactNode {
  if (name.endsWith(".sql")) return sql(source);
  if (name.endsWith(".py")) return highlightCode(source, "python");
  if (name.endsWith(".json"))
    return paint(
      source,
      /"(?:\\.|[^"\\])*"|\b(?:true|false|null)\b|-?\b\d+(?:\.\d+)?\b/g,
      (token, rest) =>
        token.startsWith('"')
          ? /^\s*:/.test(rest)
            ? "keyword"
            : "string"
          : "number",
    );
  const yaml = /\.ya?ml$/.test(name);
  return paint(source, general, (token) => {
    if (token.startsWith("#") || (token.startsWith("--") && !yaml))
      return "comment";
    if (token.startsWith('"') || token.startsWith("'")) return "string";
    if (/^\d/.test(token)) return "number";
    return "keyword";
  });
}

export function Source({ text, name }: { text: string; name: string }) {
  const lines = text.replace(/\n$/, "").split("\n").length;
  return (
    <div className="ax-code ax-source" data-dsui-scroll>
      <pre className="ax-code-numbers" aria-hidden="true">
        {Array.from({ length: lines }, (_, index) => index + 1).join("\n")}
      </pre>
      <pre className="ax-code-source">
        <code>{highlight(text.replace(/\n$/, ""), name)}</code>
      </pre>
    </div>
  );
}
