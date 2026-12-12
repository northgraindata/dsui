/* Columns as a tree: a RECORD opens to the fields inside it. */
import { useState } from "react";
import { ColumnsPanel } from "../shared/column-table";
import { Glyph } from "../shared/glyphs";
import type { Column } from "./catalog-data";

const parentOf = (name: string) =>
  name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : "";

export function Schema({
  table,
  rows,
  columns,
  showExamples,
  cost,
}: {
  table: string;
  rows?: number;
  columns: readonly Column[];
  showExamples: boolean;
  cost: string;
}) {
  const [open, setOpen] = useState<readonly string[]>([]);
  const shown = columns
    .filter((column) => {
      for (let at = parentOf(column.name); at; at = parentOf(at))
        if (!open.includes(at)) return false;
      return true;
    })
    .map((column) => {
      const depth = column.name.split(".").length - 1;
      const record = column.type === "RECORD";
      const expanded = open.includes(column.name);
      const leaf = column.name.split(".").pop();
      return {
        ...column,
        label: (
          <span className="bq-field" style={{ paddingLeft: depth * 18 }}>
            {record ? (
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() =>
                  setOpen(
                    expanded
                      ? open.filter((name) => name !== column.name)
                      : [...open, column.name],
                  )
                }
              >
                <Glyph name={expanded ? "down" : "right"} size={12} />
                <code>{leaf}</code>
              </button>
            ) : (
              <code>{leaf}</code>
            )}
          </span>
        ),
      };
    });
  return (
    <ColumnsPanel
      table={table}
      rows={rows}
      columns={shown}
      showExamples={showExamples}
      cost={cost}
    />
  );
}
