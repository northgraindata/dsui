import type { AnyActionDefinition } from "../../action";
import { defineComponent } from "../define";

/** Two-step import: inspect a file, then create a table from it. */
export interface FileImportProps {
  preview: AnyActionDefinition | string;
  load: AnyActionDefinition | string;
  browse?: AnyActionDefinition | string;
}
export const FileImport = defineComponent<FileImportProps>({
  id: "file-import",
  path: "./ui/file-import",
});
