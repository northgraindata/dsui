import { type Ref, useRef } from "react";
import { useDisplayPreferences } from "../preferences";
import { sqlTokens } from "./sql-tokens";

export function HighlightedSqlInput({
  value,
  onChange,
  onRun,
  placeholder,
  label = "SQL query",
  inputRef,
}: {
  value: string;
  onChange(value: string): void;
  onRun(): void;
  placeholder?: string;
  label?: string;
  inputRef?: Ref<HTMLTextAreaElement>;
}) {
  const preferences = useDisplayPreferences();
  const highlight = useRef<HTMLPreElement>(null);
  const numbers = useRef<HTMLDivElement>(null);
  let offset = 0;
  return (
    <div
      className="dsui-highlighted-sql-input"
      style={{
        fontSize: preferences.editorFontSize,
        tabSize: preferences.editorTabSize,
      }}
      data-wrap={preferences.editorWordWrap}
    >
      <div className="dsui-sql-line-numbers" ref={numbers} aria-hidden="true">
        {Array.from({ length: value.split("\n").length }, (_, index) => (
          // Line numbers are positional by definition and have no component state.
          // biome-ignore lint/suspicious/noArrayIndexKey: line number is the stable identity
          <div key={`line-${index + 1}`}>{index + 1}</div>
        ))}
      </div>
      <pre ref={highlight} className="dsui-sql-highlight" aria-hidden="true">
        <code>
          {sqlTokens(value).map((token) => {
            const key = offset;
            offset += token.text.length;
            return (
              <span key={key} className={`dsui-sql-token-${token.kind}`}>
                {token.text}
              </span>
            );
          })}
          {"\n"}
        </code>
      </pre>
      <textarea
        ref={inputRef}
        className="dsui-sql-editor-fallback"
        aria-label={label}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        wrap={preferences.editorWordWrap ? "soft" : "off"}
        onChange={(event) => onChange(event.target.value)}
        onScroll={(event) => {
          if (highlight.current) {
            highlight.current.scrollTop = event.currentTarget.scrollTop;
            highlight.current.scrollLeft = event.currentTarget.scrollLeft;
          }
          if (numbers.current)
            numbers.current.scrollTop = event.currentTarget.scrollTop;
        }}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
            event.preventDefault();
            onRun();
          }
        }}
      />
    </div>
  );
}
