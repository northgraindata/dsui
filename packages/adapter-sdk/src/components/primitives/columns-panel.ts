import type { AnyActionDefinition } from "../../action";
import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface ColumnsPanelProps {
  source: DataSource;
  indexes?: DataSource;
  /** Computes values over every row; without it the button is not offered. */
  summarize?: AnyActionDefinition | string;
  /** What summarizing costs, said beside the button. */
  summarizeNote?: string;
  /** Names with dots are fields of the record column before the dot. */
  nested?: boolean;
  input: Record<string, string>;
  storage?: boolean;
}
export const ColumnsPanel = defineComponent<ColumnsPanelProps>({
  id: "columns-panel",
  path: "./ui/columns-panel",
});
