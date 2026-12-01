import type { DataSource } from "../../resource";
import { defineComponent } from "../define";

export interface DataPreviewProps {
  rows: DataSource;
  columns: DataSource;
  sqlPath: string;
}
export const DataPreview = defineComponent<DataPreviewProps>({
  id: "data-preview",
  path: "./ui/data-preview",
});
