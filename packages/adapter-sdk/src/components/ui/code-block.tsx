import { Button } from "@northgraindata/dsui-ui";
import type { ReactNode } from "react";
import { useState } from "react";
import type { CodeBlockProps } from "../primitives/code-block";
import { type ComponentProps, componentProps } from "../runtime";
import { HeaderFacts } from "./header-facts";
import { WorkbenchIcon } from "./icons";
import { positioned } from "./keys";
import { sqlTokens } from "./query-editor/sql-tokens";

export function CodeBlock({
  client,
  node,
  context,
  renderNode,
}: ComponentProps) {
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
  // Prose such as an error message has no lines worth counting.
  const numbered = language !== "text" && language !== "log";
  const copyLabel = "Copy";
  return (
    <section className="dsui-code-block" data-dsui-overlay-target="code.block">
      <header>
        <h3>{label}</h3>
        <span className="dsui-toolbar-grow" />
        <Button
          type="button"
          variant="secondary"
          size="small"
          aria-label={`Copy ${label}`}
          onClick={() => {
            void navigator.clipboard
              .writeText(value)
              .then(() => setCopied(true));
          }}
        >
          <WorkbenchIcon name="copy" size={13} />
          {copied ? "Copied" : copyLabel}
        </Button>
        {props.actions
          ? positioned(
              Array.isArray(props.actions) ? props.actions : [props.actions],
            ).map(({ item, key }) => (
              <span key={key}>{renderNode(client, item, dataContext)}</span>
            ))
          : null}
      </header>
      <div className="dsui-code-body" data-dsui-scroll>
        {numbered ? (
          <pre className="dsui-code-numbers" aria-hidden="true">
            {value
              .replace(/\n$/, "")
              .split("\n")
              .map((_, index) => index + 1)
              .join("\n")}
          </pre>
        ) : null}
        <pre data-wrap={!numbered}>
          <code data-language={language}>
            {highlightCode(value.replace(/\n$/, ""), language)}
          </code>
        </pre>
      </div>
    </section>
  );
}

const TROUBLE = /\b(ERROR|FAIL|FATAL)\b|Error\b|Failure/;

function highlightLog(value: string): ReactNode {
  const lines = value.split("\n");
  return lines.map((line, at) => (
    <span
      // biome-ignore lint/suspicious/noArrayIndexKey: a log only grows
      key={at}
      className={TROUBLE.test(line) ? "dsui-code-error" : undefined}
    >
      {line}
      {at < lines.length - 1 ? "\n" : ""}
    </span>
  ));
}

function highlightSql(value: string): ReactNode {
  let at = 0;
  return sqlTokens(value).map((token) => {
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
  if (language === "sql") return highlightSql(value);
  if (language === "log") return highlightLog(value);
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
