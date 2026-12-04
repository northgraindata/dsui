import { defineComponent } from "../define";
import type { FieldReference } from "./collection";

export interface CalloutProps {
  /** `unavailable` for a failure, `warning` or `info` for less. */
  tone?: "unavailable" | "warning" | "info" | FieldReference;
  title: string | FieldReference;
  /** Kept as written, so a tool's own message keeps its lines. */
  message?: string | FieldReference;
  /** Where to read more; hidden while its path is empty. */
  link?: { label: string | FieldReference; path: string | FieldReference };
}

export interface CalloutNode {
  readonly kind: "callout";
  readonly props: CalloutProps;
}

/**
 * What went wrong, said once and in full above the details, with the way to
 * the record that says more.
 */
export const Callout = defineComponent<CalloutProps>({
  id: "callout",
  path: "./ui/callout",
});
