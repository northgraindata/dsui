import { defineComponent } from "../define";
import type { FieldReference } from "./collection";

export interface CommandBarProps {
  /** The command as it was typed. */
  command: string | FieldReference;
  /**
   * How it went, from `{ label, segments: [{ label, tone, value }] }`, drawn
   * as one divided bar.
   */
  outcome?: FieldReference;
}

export interface CommandBarNode {
  readonly kind: "command-bar";
  readonly props: CommandBarProps;
}

/** The command a run was, with a way to copy it and what came of it. */
export const CommandBar = defineComponent<CommandBarProps>({
  id: "command-bar",
  path: "./ui/command-bar",
});
