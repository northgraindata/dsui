import type { AnyActionDefinition } from "../../action";
import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface ColumnsPanelProps {
  source: DataSource;
  indexes?: DataSource;
  summarize: AnyActionDefinition | string;
  input: Record<string, string>;
  storage?: boolean;
}
export const ColumnsPanel = defineComponent<ColumnsPanelProps>({
  id: "columns-panel",
  path: "./ui/columns-panel",
});
