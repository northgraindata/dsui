import { defineComponent } from "../define";
import type { PageNode } from "../nodes";
import type { FieldReference } from "./collection";

export interface CodeBlockProps {
  label: string | FieldReference;
  value: string | FieldReference;
  /** `log` marks the lines that report an error. */
  language?: "python" | "sql" | "yaml" | "text" | "log" | FieldReference;
  data?: Readonly<Record<string, unknown>>;
  /**
   * `file` is one frame with the file's facts above its numbered lines.
   * `label` is then the file's path.
   */
  variant?: "file";
  /** `HeaderFact`s about the file, such as when it was last read. */
  facts?: FieldReference;
  actions?: PageNode | readonly PageNode[];
}

export interface CodeBlockNode {
  readonly kind: "code-block";
  readonly props: CodeBlockProps;
}

export const CodeBlock = defineComponent<CodeBlockProps>({
  id: "code-block",
  path: "./ui/code-block",
});
