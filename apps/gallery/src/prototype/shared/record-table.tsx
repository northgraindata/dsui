/*
 * One list of records. Each field says its header, width, cell and, where it
 * can be sorted by, its name; the rows and the header follow from that.
 */
import type { CSSProperties, ReactNode } from "react";
import { Glyph } from "./glyphs";
import { Row } from "./row";
import "./records.css";

export interface Field<T> {
  id: string;
  header?: ReactNode;
  /** A grid track, such as `120px` or `minmax(200px, 1fr)`. */
  width: string;
  cell: (item: T) => ReactNode;
  sortable?: boolean;
}

export function RecordTable<T>({
  items,
  fields,
  keyOf,
  to,
  label,
  minWidth = 0,
  sort,
  onSort,
  headless = false,
  className = "",
}: {
  items: readonly T[];
  fields: readonly Field<T>[];
  keyOf: (item: T) => string;
  /** Where a row leads. Without it a row only shows. */
  to?: (item: T) => string;
  label?: (item: T) => string;
  /** Below this the table scrolls sideways. */
  minWidth?: number;
  sort?: string;
  onSort?: (id: string) => void;
  headless?: boolean;
  className?: string;
}) {
  const style = {
    "--rt-columns": fields.map((field) => field.width).join(" "),
    "--rt-min": `${minWidth}px`,
  } as CSSProperties;
  const cells = (item: T) =>
    fields.map((field) => (
      <span className="rx-cell" key={field.id}>
        {field.cell(item)}
      </span>
    ));
  return (
    <div
      className={`ax-table rx-table ${className}`}
      style={style}
      data-dsui-scroll
    >
      {headless ? null : (
        <div className="ax-thead">
          {fields.map((field) =>
            field.sortable && onSort ? (
              <button
                type="button"
                key={field.id}
                aria-pressed={sort === field.id}
                onClick={() => onSort(field.id)}
              >
                {field.header}
                {sort === field.id ? <Glyph name="down" size={11} /> : null}
              </button>
            ) : (
              <span key={field.id}>{field.header}</span>
            ),
          )}
        </div>
      )}
      {items.map((item) =>
        to ? (
          <Row key={keyOf(item)} to={to(item)} label={label?.(item)}>
            {cells(item)}
          </Row>
        ) : (
          <div className="ax-tr ax-tr-static" key={keyOf(item)}>
            {cells(item)}
          </div>
        ),
      )}
    </div>
  );
}
