/* One database's objects. */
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
import { stamp } from "../shared/time";
import { Panel } from "../shared/ui";
import {
  databases,
  type Item,
  items,
  type Kind,
  MAIN,
  problemOf,
} from "./catalog-data";
import { Header, objectPath } from "./parts";

export const kinds: Record<Kind, [label: string, icon: GlyphName]> = {
  table: ["Tables", "table"],
  view: ["Views", "view"],
  materialized: ["Materialized views", "bolt"],
  dynamic: ["Dynamic tables", "retry"],
  external: ["External tables", "plug"],
  stage: ["Stages", "folder"],
  stream: ["Streams", "arrow"],
  fileformat: ["File formats", "settings"],
  sequence: ["Sequences", "history"],
  function: ["Functions", "python"],
  procedure: ["Procedures", "sql"],
};

type Sort = "name" | "rows" | "size" | "altered";
const orders: Record<Sort, (a: Item, b: Item) => number> = {
  name: (a, b) => a.key.localeCompare(b.key),
  rows: (a, b) => (b.rows ?? -1) - (a.rows ?? -1),
  size: (a, b) => (b.bytes ?? -1) - (a.bytes ?? -1),
  altered: (a, b) => Number(b.altered) - Number(a.altered),
};

const fields: Field<Item>[] = [
  {
    id: "kind",
    width: "14px",
    cell: (item) => {
      const problem = problemOf(item);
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
          {problemOf(item) ? (
            <em className="rx-bad"> · {problemOf(item)?.label}</em>
          ) : null}
        </small>
      </span>
    ),
  },
  {
    id: "rows",
    header: "Rows",
    width: "90px",
    sortable: true,
    cell: (item) => (item.rows ? count(item.rows) : "-"),
  },
  {
    id: "size",
    header: "Size",
    width: "96px",
    sortable: true,
    cell: (item) => (item.bytes ? bytes(item.bytes) : "-"),
  },
  {
    id: "clustering",
    header: "Clustered by",
    width: "170px",
    cell: (item) => <code className="rx-engine">{item.clustering ?? "-"}</code>,
  },
  {
    id: "altered",
    header: "Last altered",
    width: "120px",
    sortable: true,
    cell: (item) => stamp(item.altered),
  },
];

export function Catalog({ query }: { query: URLSearchParams }) {
  const [stored, setStored] = useRemembered("sf:catalog", {
    text: "",
    kind: "",
    database: MAIN,
    schema: "",
    sort: "size" as Sort,
  });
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
        Number(Boolean(problemOf(b))) - Number(Boolean(problemOf(a))) ||
        orders[filters.sort](a, b),
    );
  const { visible, pager } = usePages(
    "sf:catalog",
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
          className="sf-objects"
          items={visible}
          fields={fields}
          keyOf={(item) => item.key}
          to={(item) => objectPath(item.key)}
          sort={filters.sort}
          onSort={(sort) => setFilters({ ...filters, sort: sort as Sort })}
          minWidth={860}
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
