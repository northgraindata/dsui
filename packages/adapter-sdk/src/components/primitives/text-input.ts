import { defineComponent } from "../define";
import type { FieldReference } from "./collection";
export interface TextInputProps {
  name: string;
  label?: string;
  /** Text, or `{ field }` to read it from the record in context. */
  value?: string | FieldReference;
  onChange?: (value: string) => void;
  placeholder?: string;
  secret?: boolean;
  /** Sent with the form and never shown, such as the record's ID. */
  hidden?: boolean;
  /** Shown but fixed, such as the ID that names the record being edited. */
  readOnly?: boolean;
  /** The rest lay a field out inside a `Form`. */
  /** A short remark beside the label. */
  hint?: string;
  /** A heading that starts a part of the form, before this field. */
  heading?: string;
  /** `half` and `quarter` let neighbours share a line. */
  width?: "half" | "three-quarters" | "quarter";
  /** Values offered while typing; any other text is still accepted. */
  suggestions?: readonly string[];
  /** Several lines of text, such as JSON. */
  multiline?: boolean;
  /** Fields with the same text are folded away under it. */
  fold?: string;
}

export interface TextInputNode {
  readonly kind: "text-input";
  readonly props: TextInputProps;
}

export const TextInput = defineComponent<TextInputProps>({
  id: "text-input",
  path: "./ui/text-input",
});
