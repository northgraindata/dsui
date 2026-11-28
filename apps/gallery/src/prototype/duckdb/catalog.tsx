/* Every object of every attached database in one list. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { count } from "../shared/format";
import { Glyph, type GlyphName } from "../shared/glyphs";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  usePages,
  useRemembered,
} from "../shared/list";
import { LoadData } from "../shared/load-data";
import { TypeFilter } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { oneLine } from "../shared/records";
import { Panel } from "../shared/ui";
import {
  databaseNames,
  type Item,
  items,
  type Kind,
  MAIN,
  schemaNames,
} from "./catalog-data";
import { source } from "./files";
import { Header, objectPath } from "./parts";

export const kinds: Record<Kind, [label: string, icon: GlyphName]> = {
  table: ["Tables", "table"],
  view: ["Views", "view"],
  macro: ["Macros", "bolt"],
  sequence: ["Sequences", "history"],
};

type Sort = "name" | "rows" | "columns";
const orders: Record<Sort, (a: Item, b: Item) => number> = {
  name: (a, b) => a.key.localeCompare(b.key),
  rows: (a, b) => (b.rows ?? -1) - (a.rows ?? -1),
  columns: (a, b) => b.columns.length - a.columns.length,
};

const identity: Field<Item>[] = [
  {
    id: "kind",
    width: "14px",
    cell: (item) => (
      <span className="rx-kind" title={kinds[item.kind][0]}>
        <Glyph name={kinds[item.kind][1]} size={13} />
      </span>
    ),
  },
  {
    id: "name",
    header: "Name",
    width: "minmax(220px, 1fr)",
    sortable: true,
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>
          {databaseNames.length > 1 ? `${item.database}.` : ""}
          {item.schema}
        </small>
      </span>
    ),
  },
];

const objectFields: Field<Item>[] = [
  ...identity,
  {
    id: "rows",
    header: "Rows",
    width: "100px",
    sortable: true,
    cell: (item) => (item.rows === undefined ? "-" : `≈ ${count(item.rows)}`),
  },
  {
    id: "columns",
    header: "Columns",
    width: "90px",
    sortable: true,
    cell: (item) => item.columns.length || "-",
  },
  {
    id: "indexes",
    header: "Indexes",
    width: "80px",
    cell: (item) => item.indexes.length || "-",
  },
];

const otherFields = (kind: "macro" | "sequence"): Field<Item>[] => [
  ...identity,
  {
    id: "value",
    header: kind === "macro" ? "Parameters" : "Last value",
    width: "180px",
    cell: (item) => (
      <code>{item.parameters ?? item.sequence?.last.toLocaleString("en")}</code>
    ),
  },
  {
    id: "detail",
    header: kind === "macro" ? "Definition" : "Step",
    width: "minmax(0, 1.4fr)",
    cell: (item) => (
      <code className="rx-engine">
        {item.sequence
          ? item.sequence.increment
          : oneLine(item.definition ?? "").replace(/^.* AS /, "")}
      </code>
    ),
  },
];

export function Catalog({ query }: { query: URLSearchParams }) {
  const [stored, setStored] = useRemembered("dk:catalog", {
    text: "",
    kind: "",
    database: "",
    schema: "",
    sort: "rows" as Sort,
  });
  // A link from elsewhere narrows the list until a filter is changed here.
  const wanted = query.get("schema");
  const [handed, setHanded] = useState(
    wanted
      ? {
          text: "",
          kind: "",
          database: query.get("database") ?? "",
          schema: wanted,
        }
      : undefined,
  );
  const filters = { ...stored, ...handed };
  const setFilters = (next: typeof stored) => {
    setHanded(undefined);
    setStored(next);
  };
  const [adding, setAdding] = useState(false);
  const rows = items
    .filter(
      (item) =>
        (!filters.kind || item.kind === filters.kind) &&
        (!filters.database || item.database === filters.database) &&
        (!filters.schema || item.schema === filters.schema) &&
        item.key.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort(orders[filters.sort]);
  const { visible, pager } = usePages(
    "dk:catalog",
    rows,
    JSON.stringify(filters),
  );
  const only = filters.kind;
  return (
    <>
      <Header
        art="tables"
        title="Catalog"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Glyph name="plus" />
            Load data
          </Button>
        }
      />
      <Toolbar>
        <Search
          label="Search the catalog"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <TypeFilter
          kinds={kinds}
          value={filters.kind}
          onChange={(kind) => setFilters({ ...filters, kind })}
        />
        {databaseNames.length > 1 ? (
          <Choice
            all="All databases"
            value={filters.database}
            options={databaseNames}
            onChange={(database) => setFilters({ ...filters, database })}
          />
        ) : null}
        {schemaNames.length > 1 ? (
          <Choice
            all="All schemas"
            value={filters.schema}
            options={schemaNames}
            onChange={(schema) => setFilters({ ...filters, schema })}
          />
        ) : null}
      </Toolbar>
      <Panel flush>
        <RecordTable
          className={
            only === "macro" || only === "sequence" ? "dk-others" : "dk-objects"
          }
          items={visible}
          fields={
            only === "macro" || only === "sequence"
              ? otherFields(only)
              : objectFields
          }
          keyOf={(item) => item.key}
          to={(item) => objectPath(item.key)}
          sort={filters.sort}
          onSort={(sort) => setFilters({ ...filters, sort: sort as Sort })}
          minWidth={660}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({
                ...filters,
                text: "",
                kind: "",
                database: "",
                schema: "",
              })
            }
          />
        )}
      </Panel>
      {adding ? (
        <LoadData
          source={source}
          schemas={schemaNames}
          initialSchema={schemaNames.includes("raw") ? "raw" : "main"}
          qualify={(schema, table) => `${MAIN}.${schema}.${table}`}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </>
  );
}
