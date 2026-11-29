import { expect, test } from "bun:test";
import { isValidElement, type ReactNode } from "react";
import { highlightCode } from "./code-block";

const marked = (yaml: string) =>
  [highlightCode(yaml, "yaml")]
    .flat()
    .filter((part: ReactNode) => isValidElement(part))
    .map((part) => {
      const { className, children } = (
        part as { props: { className: string; children: string } }
      ).props;
      return `${className.replace("dsui-code-", "")} ${children}`;
    });

const text = (yaml: string) =>
  [highlightCode(yaml, "yaml")]
    .flat()
    .map((part) =>
      isValidElement(part)
        ? (part.props as { children: string }).children
        : part,
    )
    .join("");

test("YAML marks keys, quoted strings and comments, and keeps the text", () => {
  const yaml = `# adapters
adapters:
  dbt:
    repository: "git+https://github.com/o/r#main"  # pinned
    url: http://host:5454
list:
  - id: 'a: b'
`;
  expect(marked(yaml)).toEqual([
    "comment # adapters",
    "keyword adapters",
    "keyword dbt",
    "keyword repository",
    'string "git+https://github.com/o/r#main"',
    "comment # pinned",
    "keyword url",
    "keyword list",
    "keyword id",
    "string 'a: b'",
  ]);
  expect(text(yaml)).toBe(yaml);
});
