import { defineComponent } from "../define";
import type { FieldReference } from "./collection";

export interface CodeBlockProps {
  label: string | FieldReference;
  value: string | FieldReference;
  language?: "python" | "sql" | "yaml" | "text" | FieldReference;
  data?: Readonly<Record<string, unknown>>;
  /**
   * `file` is one frame with the file's facts above its numbered lines.
   * `label` is then the file's path.
   */
  variant?: "file";
  /** `HeaderFact`s about the file, such as when it was last read. */
  facts?: FieldReference;
}

export interface CodeBlockNode {
  readonly kind: "code-block";
  readonly props: CodeBlockProps;
}

export const CodeBlock = defineComponent<CodeBlockProps>({
  id: "code-block",
  path: "./ui/code-block",
});
