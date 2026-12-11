/* One project's objects. */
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
import { type Item, items, type Kind, projects } from "./catalog-data";
import { PROJECT } from "./data";
import { Header, objectPath } from "./parts";

export const kinds: Record<Kind, [label: string, icon: GlyphName]> = {
  table: ["Tables", "table"],
  view: ["Views", "view"],
  materialized: ["Materialized views", "bolt"],
  external: ["External tables", "plug"],
  snapshot: ["Snapshots", "history"],
  function: ["Routines: functions", "python"],
  procedure: ["Routines: procedures", "sql"],
  model: ["Models", "layers"],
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
    cell: (item) =>
      item.problem ? (
        <Dot tone="failed" label={item.problem.label} />
      ) : (
        <span className="rx-kind" title={kinds[item.kind][0]}>
          <Glyph name={kinds[item.kind][1]} size={13} />
        </span>
      ),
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
          {item.dataset}
          {item.problem ? (
            <em className="rx-bad"> · {item.problem.label}</em>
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
    id: "partitioned",
    header: "Partitioned by",
    width: "140px",
    cell: (item) => (
      <code className="rx-engine">{item.partitionedBy ?? "-"}</code>
    ),
  },
  {
    id: "clustered",
    header: "Clustered by",
    width: "170px",
    cell: (item) => (
      <code className="rx-engine" title={item.clusteredBy}>
        {item.clusteredBy ?? "-"}
      </code>
    ),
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
  const [stored, setStored] = useRemembered("bq:catalog", {
    text: "",
    kind: "",
    project: PROJECT,
    dataset: "",
    sort: "size" as Sort,
  });
  const wanted = query.get("dataset");
  const [handed, setHanded] = useState(
    wanted
      ? {
          text: "",
          kind: "",
          project: query.get("project") ?? PROJECT,
          dataset: wanted,
        }
      : undefined,
  );
  const filters = { ...stored, ...handed };
  const setFilters = (next: typeof stored) => {
    setHanded(undefined);
    setStored(next);
  };
  const here = items.filter((item) => item.project === filters.project);
  const rows = here
    .filter(
      (item) =>
        (!filters.kind || item.kind === filters.kind) &&
        (!filters.dataset || item.dataset === filters.dataset) &&
        item.key.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(Boolean(b.problem)) - Number(Boolean(a.problem)) ||
        orders[filters.sort](a, b),
    );
  const { visible, pager } = usePages(
    "bq:catalog",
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
          databases={projects}
          value={filters.project}
          onChange={(project) =>
            setFilters({ ...filters, project, dataset: "" })
          }
        />
        <Choice
          all="All datasets"
          value={filters.dataset}
          options={unique(here.map((item) => item.dataset))}
          onChange={(dataset) => setFilters({ ...filters, dataset })}
        />
      </Toolbar>
      <Panel flush>
        <RecordTable
          items={visible}
          fields={fields}
          keyOf={(item) => item.key}
          to={(item) => objectPath(item.key)}
          sort={filters.sort}
          onSort={(sort) => setFilters({ ...filters, sort: sort as Sort })}
          minWidth={980}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({ ...filters, text: "", kind: "", dataset: "" })
            }
          />
        )}
      </Panel>
    </>
  );
}
