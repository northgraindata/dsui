/*
 * A table's columns. Name, type and a few example values come first; each tool
 * adds the fields it alone knows, such as size on disk or compression.
 */
import { Button } from "@northgraindata/dsui-ui";
import { type ReactNode, useMemo, useState } from "react";
import { count, seeded } from "./format";
import { Glyph } from "./glyphs";
import { Segments } from "./list";
import { type Field, RecordTable } from "./record-table";
import { Bar } from "./records";
import { sampleRows } from "./sample";
import { Panel } from "./ui";

export interface ColumnRow {
  name: string;
  type: string;
  /** What the column is part of, such as a key. */
  badges?: readonly string[];
  comment?: string;
  /** Drawn instead of the name, such as a field nested in a record. */
  label?: ReactNode;
  /** A line under the type, such as its codec. */
  typeNote?: string;
}

const SHOWN = 3;
/** About as many characters as the preview's track holds. */
const ROOM = 24;

/** As many values as fit whole, and at least one, so none look alike. */
function fitting(values: string[]) {
  let used = 0;
  return values.filter((value, at) => {
    used += value.length + 2;
    return at === 0 || used <= ROOM;
  });
}

/** The first distinct values among the first rows, as the Data tab has them. */
function examplesOf(columns: readonly ColumnRow[]) {
  const rows = sampleRows(columns, 100);
  return new Map(
    columns.map((column, at) => [
      column.name,
      fitting([...new Set(rows.map((row) => row[at] ?? ""))].slice(0, SHOWN)),
    ]),
  );
}

export function ColumnTable<T extends ColumnRow>({
  columns,
  extra = [],
  sort,
  onSort,
  sortableName = false,
  minWidth = 700,
  className = "",
  showExamples = true,
}: {
  columns: readonly T[];
  /** Off where reading values costs something that has to be asked for. */
  showExamples?: boolean;
  extra?: readonly Field<T>[];
  sort?: string;
  onSort?: (id: string) => void;
  sortableName?: boolean;
  minWidth?: number;
  className?: string;
}) {
  const examples = useMemo(() => examplesOf(columns), [columns]);
  const own: Field<T>[] = [
    {
      id: "name",
      header: "Column",
      width: "minmax(170px, 1fr)",
      sortable: sortableName,
      cell: (column) => (
        <span className="rx-two">
          <span className="rx-field-name">
            {column.label ?? <code>{column.name}</code>}
            {column.badges?.map((badge) => (
              <b key={badge}>{badge}</b>
            ))}
          </span>
          {column.comment ? <small>{column.comment}</small> : null}
        </span>
      ),
    },
    {
      id: "type",
      header: "Type",
      width: "minmax(120px, 0.8fr)",
      cell: (column) => (
        <span className="rx-two">
          <code className="rx-type" title={column.type}>
            {column.type}
          </code>
          {column.typeNote ? <small>{column.typeNote}</small> : null}
        </span>
      ),
    },
    {
      id: "examples",
      header: "Examples",
      width: "minmax(180px, 1.2fr)",
      cell: (column) => {
        const values = examples.get(column.name) ?? [];
        return (
          <span className="rx-examples" title={values.join("\n")}>
            {values.map((value) => (
              <code key={value}>{value}</code>
            ))}
          </span>
        );
      },
    },
    ...extra,
  ];
  const fields = own.filter((field) => showExamples || field.id !== "examples");
  return (
    <RecordTable
      items={columns}
      fields={fields}
      keyOf={(column) => column.name}
      sort={sort}
      onSort={onSort}
      minWidth={minWidth}
      className={className}
    />
  );
}

const first: Record<string, [string, string]> = {
  status: ["cancelled", "shipped"],
  country: ["AT", "US"],
  currency: ["EUR", "USD"],
  plan: ["business", "team"],
  event: ["add_to_cart", "signup"],
  device: ["desktop", "tablet"],
  level: ["ERROR", "WARN"],
};

/**
 * Invented, shaped like DuckDB's `SUMMARIZE` and ClickHouse's `min`, `max`,
 * `uniq` and `countIf(x IS NULL)`. The distinct count is approximate in both.
 */
function summaryOf(table: string, column: ColumnRow, rows: number) {
  const next = seeded(`${table}.${column.name}`);
  const numbers = /int|decimal|double|float/i.test(column.type);
  const dates = /date|time/i.test(column.type);
  const nullable = /nullable/i.test(column.type) || next() > 0.55;
  return {
    min: numbers
      ? "1"
      : dates
        ? "2023-01-02"
        : (first[column.name]?.[0] ?? "-"),
    max: numbers
      ? Math.round(rows * (0.5 + next())).toLocaleString("en")
      : dates
        ? "2026-11-27"
        : (first[column.name]?.[1] ?? "-"),
    unique: first[column.name]
      ? 3 + Math.floor(next() * 40)
      : Math.round(rows * next() * 0.7) + 2,
    nulls: nullable ? next() * 18 : 0,
  };
}

function summaryFields<T extends ColumnRow>(
  table: string,
  rows: number,
): Field<T>[] {
  const of = (column: T) => summaryOf(table, column, rows);
  return [
    {
      id: "min",
      header: "Min",
      width: "96px",
      cell: (column) => <code className="rx-engine">{of(column).min}</code>,
    },
    {
      id: "max",
      header: "Max",
      width: "110px",
      cell: (column) => <code className="rx-engine">{of(column).max}</code>,
    },
    {
      id: "unique",
      header: "Distinct ≈",
      width: "86px",
      cell: (column) => count(of(column).unique),
    },
    {
      id: "nulls",
      header: "Null",
      width: "112px",
      cell: (column) => {
        const { nulls } = of(column);
        return (
          <span className="rx-share">
            <Bar share={nulls / 100} label="Share of nulls" />
            <small>{nulls.toFixed(nulls ? 1 : 0)}%</small>
          </span>
        );
      },
    },
  ];
}

/**
 * The Columns tab of every database. "Storage" holds what the tool knows about
 * how a column is kept; "Values" reads the data, so only when asked.
 */
export function ColumnsPanel<T extends ColumnRow>({
  table,
  rows,
  columns,
  storage = [],
  sort,
  onSort,
  sortableName,
  className,
  showExamples,
  cost,
}: {
  showExamples?: boolean;
  /** What reading the values uses up, such as which warehouse runs it. */
  cost?: string;
  /** The table's full name. */
  table: string;
  /** How many rows a summary would read. Unknown for a view. */
  rows?: number;
  columns: readonly T[];
  storage?: readonly Field<T>[];
  sort?: string;
  onSort?: (id: string) => void;
  sortableName?: boolean;
  className?: string;
}) {
  const [view, setView] = useState(storage.length ? "storage" : "values");
  const [summarized, setSummarized] = useState(false);
  const values = view === "values";
  const extra = values
    ? summarized
      ? summaryFields<T>(table, rows ?? 40_000)
      : []
    : storage;
  const ask = values && !summarized;
  return (
    <>
      {storage.length || ask ? (
        <div className="rx-views">
          {storage.length ? (
            <Segments
              label="Show"
              value={view}
              onChange={setView}
              options={[
                { value: "storage", label: "Storage" },
                { value: "values", label: "Values" },
              ]}
            />
          ) : null}
          {ask ? (
            <>
              <Button
                variant="secondary"
                size="small"
                onClick={() => setSummarized(true)}
              >
                <Glyph name="bolt" size={13} />
                Summarize values
              </Button>
              <small>
                {rows === undefined
                  ? "Runs the view over all its data"
                  : `Reads all ${count(rows)} rows`}
                {cost ? ` · ${cost}` : ""}
              </small>
            </>
          ) : null}
        </div>
      ) : null}
      <Panel flush>
        <ColumnTable
          className={className}
          columns={columns}
          showExamples={showExamples}
          extra={extra}
          sort={sort}
          onSort={onSort}
          sortableName={sortableName}
          minWidth={extra.length > 2 ? 980 : 660}
        />
      </Panel>
    </>
  );
}
