import type { DataSource } from "../../resource";
import { defineComponent } from "../define";
import type { ServerPagination } from "./paging";
import type { TableRowAction } from "./table";

/** A paged list whose rows disclose their facts and secondary actions. */
export interface ExpandableListProps {
  source: DataSource;
  paged: ServerPagination;
  titleField: string;
  descriptionField: string;
  statusField: string;
  toneField: string;
  facts: readonly { label: string; field: string }[];
  actions: readonly TableRowAction[];
}
export const ExpandableList = defineComponent<ExpandableListProps>({
  id: "expandable-list",
  path: "./ui/expandable-list",
});
