import type { CSSProperties, Ref } from "react";
import {
  SqlEditor,
  type SqlEditorHandle,
} from "../../../../../packages/adapter-sdk/src/components/ui/query-editor/sql-editor";
import "./workbench.css";

export type { SqlEditorHandle };

/* The SDK's SQL editor, as tall as its statement within bounds. */
export function Editor({
  rows = 6,
  fill,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
  onRun: () => void;
  label: string;
  rows?: number;
  fill?: boolean;
  ref?: Ref<SqlEditorHandle>;
}) {
  const lines = Math.max(rows, props.value.split("\n").length + 1);
  return (
    <div
      className="wb-editor"
      style={
        fill
          ? undefined
          : ({
              "--wb-editor": `${Math.min(lines * 20 + 16, 560)}px`,
            } as CSSProperties)
      }
    >
      <SqlEditor {...props} />
    </div>
  );
}
