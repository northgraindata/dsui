import { Button } from "@northgraindata/dsui-ui";
import type { ReactNode } from "react";
import { useState } from "react";
import type { CodeBlockProps } from "../primitives/code-block";
import { type ComponentProps, componentProps } from "../runtime";
import { HeaderFacts } from "./header-facts";

export function CodeBlock({ node, context }: ComponentProps) {
  const props = componentProps<CodeBlockProps>(node);
  const [copied, setCopied] = useState(false);
  if (!props) return null;
  const dataContext = props.data
    ? { ...props.data, ...(context ?? {}) }
    : context;
  const label = resolve(props.label, dataContext) ?? "Code";
  const value = resolve(props.value, dataContext) ?? "";
  const language = resolve(props.language, dataContext) ?? "text";
  if (props.variant === "file")
    return (
      <div className="dsui-file" data-dsui-overlay-target="code.block">
        <div className="dsui-file-bar">
          <code>{label}</code>
          <span className="dsui-toolbar-grow" />
          <HeaderFacts
            value={props.facts ? dataContext?.[props.facts.field] : undefined}
          />
          <Button
            type="button"
            variant="secondary"
            size="small"
            onClick={() => {
              void navigator.clipboard
                .writeText(value)
                .then(() => setCopied(true));
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        <div className="dsui-file-code" data-dsui-scroll>
          <pre className="dsui-file-numbers" aria-hidden="true">
            {value
              .split("\n")
              .map((_, index) => index + 1)
              .join("\n")}
          </pre>
          <pre>
            <code data-language={language}>
              {highlightCode(value, language)}
            </code>
          </pre>
        </div>
      </div>
    );
  return (
    <div className="dsui-code-block" data-dsui-overlay-target="code.block">
      <h3>{label}</h3>
      <div>
        <pre>
          <code data-language={language}>{highlightCode(value, language)}</code>
        </pre>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label={`Copy ${label}`}
          onClick={() => {
            void navigator.clipboard
              .writeText(value)
              .then(() => setCopied(true));
          }}
        >
          {copied ? "✓" : "⧉"}
        </Button>
      </div>
    </div>
  );
}

/** A key, a quoted string or a comment; plain values keep the text colour. */
const YAML =
  /(?<comment>(?<=^|\s)#.*$)|(?<string>"(?:\\.|[^"\\])*"|'(?:[^']|'')*')|(?<keyword>(?<=^[ \t]*(?:- )?)[\w.-]+(?=:(?:\s|$)))/gm;

function highlightYaml(value: string): ReactNode {
  const tokens: ReactNode[] = [];
  let cursor = 0;
  for (const match of value.matchAll(YAML)) {
    const kind = Object.entries(match.groups ?? {}).find(([, text]) => text);
    if (!kind) continue;
    tokens.push(
      value.slice(cursor, match.index),
      <span className={`dsui-code-${kind[0]}`} key={match.index}>
        {match[0]}
      </span>,
    );
    cursor = match.index + match[0].length;
  }
  tokens.push(value.slice(cursor));
  return tokens;
}

export function highlightCode(value: string, language: string): ReactNode {
  if (language === "yaml") return highlightYaml(value);
  if (language !== "python") return value;
  const pattern =
    /(#.*$|'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|@[A-Za-z_][\w.]*|\b(?:and|as|assert|async|await|break|case|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|match|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b|\b(?:True|False|None)\b|\b\d+(?:\.\d+)?\b)/gm;
  const tokens: ReactNode[] = [];
  let cursor = 0;
  let index = 0;
  for (const match of value.matchAll(pattern)) {
    const start = match.index ?? 0;
    if (start > cursor) tokens.push(value.slice(cursor, start));
    const token = match[0];
    const kind = token.startsWith("#")
      ? "comment"
      : token.startsWith("'") || token.startsWith('"')
        ? "string"
        : token.startsWith("@")
          ? "decorator"
          : /^(True|False|None)$/.test(token)
            ? "constant"
            : /^\d/.test(token)
              ? "number"
              : "keyword";
    tokens.push(
      <span className={`dsui-code-${kind}`} key={`${start}-${index++}`}>
        {token}
      </span>,
    );
    cursor = start + token.length;
  }
  if (cursor < value.length) tokens.push(value.slice(cursor));
  return tokens;
}

export default CodeBlock;

function resolve(
  value: unknown,
  context: Record<string, unknown> | undefined,
): string | undefined {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object" || !("field" in value))
    return undefined;
  const result = String(value.field)
    .split(".")
    .reduce<unknown>(
      (current, key) =>
        current && typeof current === "object"
          ? (current as Record<string, unknown>)[key]
          : undefined,
      context,
    );
  return result === undefined || result === null ? undefined : String(result);
}
