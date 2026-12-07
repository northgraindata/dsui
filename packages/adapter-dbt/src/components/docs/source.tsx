/* SQL with line numbers, colored as the SDK's editor colors it. */
import { sqlTokens } from "@northgraindata/dsui-adapter-sdk/components/ui/query-editor/sql-tokens";

export function Source({ text }: { text: string }) {
  const source = text.replace(/\n$/, "");
  let at = 0;
  return (
    <div className="db-source" data-dsui-scroll>
      <pre className="db-source-numbers" aria-hidden="true">
        {Array.from(
          { length: source.split("\n").length },
          (_, line) => line + 1,
        ).join("\n")}
      </pre>
      <pre>
        <code>
          {sqlTokens(source).map((token) => {
            const key = at;
            at += token.text.length;
            return token.kind === "plain" ? (
              token.text
            ) : (
              <span className={`dsui-sql-token-${token.kind}`} key={key}>
                {token.text}
              </span>
            );
          })}
        </code>
      </pre>
    </div>
  );
}
