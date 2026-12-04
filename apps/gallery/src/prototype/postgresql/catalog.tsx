/*
 * One database's objects. PostgreSQL answers for one database per connection,
 * so the list is never of all of them at once.
 */
import { useState } from "react";
import { bytes, count } from "../shared/format";
import { Glyph, type GlyphName } from "../shared/glyphs";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { DatabaseSelect, TypeFilter } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot } from "../shared/records";
import { Panel } from "../shared/ui";
import {
  databases,
  deadShare,
  type Item,
  items,
  type Kind,
  MAIN,
  problemsOf,
} from "./catalog-data";
import { Header, objectPath } from "./parts";

export const kinds: Record<Kind, [label: string, icon: GlyphName]> = {
  table: ["Tables", "table"],
  partitioned: ["Partitioned tables", "layers"],
  view: ["Views", "view"],
  matview: ["Materialized views", "bolt"],
  foreign: ["Foreign tables", "plug"],
  sequence: ["Sequences", "history"],
  function: ["Functions", "python"],
};

type Sort = "name" | "rows" | "size" | "dead";
const orders: Record<Sort, (a: Item, b: Item) => number> = {
  name: (a, b) => a.key.localeCompare(b.key),
  rows: (a, b) => (b.rows ?? -1) - (a.rows ?? -1),
  size: (a, b) => (b.size ?? -1) - (a.size ?? -1),
  dead: (a, b) => deadShare(b) - deadShare(a),
};

const fields: Field<Item>[] = [
  {
    id: "kind",
    width: "14px",
    cell: (item) => {
      const [problem] = problemsOf(item);
      return problem ? (
        <Dot tone="failed" label={problem.label} />
      ) : (
        <span className="rx-kind" title={kinds[item.kind][0]}>
          <Glyph name={kinds[item.kind][1]} size={13} />
        </span>
      );
    },
  },
  {
    id: "name",
    header: "Name",
    width: "minmax(230px, 1fr)",
    sortable: true,
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>
          {item.schema}
          {problemsOf(item).length ? (
            <em className="rx-bad">
              {" · "}
              {problemsOf(item)
                .map((problem) => problem.label)
                .join(", ")}
            </em>
          ) : null}
        </small>
      </span>
    ),
  },
  {
    id: "rows",
    header: "Rows",
    width: "96px",
    sortable: true,
    cell: (item) => (item.rows ? `≈ ${count(item.rows)}` : "-"),
  },
  {
    id: "size",
    header: "Total size",
    width: "96px",
    sortable: true,
    cell: (item) => (item.size ? bytes(item.size) : "-"),
  },
  {
    id: "indexes",
    header: "Indexes",
    width: "70px",
    cell: (item) => item.indexes.length || "-",
  },
  {
    id: "dead",
    header: "Dead rows",
    width: "90px",
    sortable: true,
    cell: (item) =>
      item.vacuum ? (
        <span className={deadShare(item) > 0.2 ? "rx-bad" : undefined}>
          {(deadShare(item) * 100).toFixed(1)}%
        </span>
      ) : (
        "-"
      ),
  },
];

export function Catalog({ query }: { query: URLSearchParams }) {
  const [stored, setStored] = useRemembered("pg:catalog", {
    text: "",
    kind: "",
    database: MAIN,
    schema: "",
    sort: "size" as Sort,
  });
  // A link from elsewhere narrows the list until a filter is changed here.
  const wanted = query.get("schema");
  const [handed, setHanded] = useState(
    wanted
      ? {
          text: "",
          kind: "",
          database: query.get("database") ?? MAIN,
          schema: wanted,
        }
      : undefined,
  );
  const filters = { ...stored, ...handed };
  const setFilters = (next: typeof stored) => {
    setHanded(undefined);
    setStored(next);
  };
  const here = items.filter((item) => item.database === filters.database);
  const rows = here
    .filter(
      (item) =>
        (!filters.kind || item.kind === filters.kind) &&
        (!filters.schema || item.schema === filters.schema) &&
        item.key.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(problemsOf(b).length > 0) - Number(problemsOf(a).length > 0) ||
        orders[filters.sort](a, b),
    );
  const { visible, pager } = usePages(
    "pg:catalog",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Header art="tables" title="Catalog" />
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
        <DatabaseSelect
          databases={databases}
          value={filters.database}
          onChange={(database) =>
            setFilters({ ...filters, database, schema: "" })
          }
        />
        <Choice
          all="All schemas"
          value={filters.schema}
          options={unique(here.map((item) => item.schema))}
          onChange={(schema) => setFilters({ ...filters, schema })}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          className="pg-objects"
          items={visible}
          fields={fields}
          keyOf={(item) => item.key}
          to={(item) => objectPath(item.key)}
          sort={filters.sort}
          onSort={(sort) => setFilters({ ...filters, sort: sort as Sort })}
          minWidth={780}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({ ...filters, text: "", kind: "", schema: "" })
            }
          />
        )}
      </Panel>
    </>
  );
}
