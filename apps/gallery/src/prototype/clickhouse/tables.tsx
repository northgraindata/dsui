/* Every table in one list, because a catalog is too long for a tree. */
import { useState } from "react";
import { bytes, count, ratio, times } from "../shared/format";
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
import { TypeFilter } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Panel } from "../shared/ui";
import {
  databases,
  isMergeTree,
  type Kind,
  partsOf,
  type Table,
  tables,
} from "./catalog";
import { issuesOf, partsShare, tablePath } from "./issues";
import { Bar, Dot, Header } from "./parts";
import { DictionaryList, ViewList } from "./table-kinds";

export const kinds: Record<Kind, [label: string, icon: GlyphName]> = {
  table: ["Tables", "table"],
  view: ["Views", "view"],
  "materialized-view": ["Materialized views", "bolt"],
  dictionary: ["Dictionaries", "sql"],
};

type Sort = "name" | "rows" | "size" | "ratio" | "parts";

const orders: Record<Sort, (a: Table, b: Table) => number> = {
  name: (a, b) => a.key.localeCompare(b.key),
  rows: (a, b) => b.rows - a.rows,
  size: (a, b) => b.compressed - a.compressed,
  ratio: (a, b) =>
    ratio(b.uncompressed, b.compressed) - ratio(a.uncompressed, a.compressed),
  parts: (a, b) => partsOf(b) - partsOf(a),
};

export function Tables({ query }: { query: URLSearchParams }) {
  const [stored, setStored] = useRemembered("ck:tables", {
    text: "",
    database: "",
    engine: "",
    kind: "all",
    sort: "size" as Sort,
  });
  // A link from elsewhere narrows the list until a filter is changed here.
  const database = query.get("database");
  const show = query.get("show");
  const [handed, setHanded] = useState(
    database || show
      ? {
          text: "",
          engine: "",
          database: database ?? "",
          kind: show ?? "all",
        }
      : undefined,
  );
  const filters = { ...stored, ...handed };
  const setFilters = (next: typeof stored) => {
    setHanded(undefined);
    setStored(next);
  };
  const kind = filters.kind in kinds ? filters.kind : "all";
  const rows = tables
    .filter(
      (item) =>
        (kind === "all" || item.kind === kind) &&
        (!filters.database || item.database === filters.database) &&
        (!filters.engine || item.engine === filters.engine) &&
        `${item.key} ${item.comment ?? ""}`
          .toLowerCase()
          .includes(filters.text.toLowerCase()),
    )
    // Whatever is broken stays on top, however the rest is sorted.
    .sort(
      (a, b) =>
        Number(issuesOf(b.key).length > 0) -
          Number(issuesOf(a.key).length > 0) || orders[filters.sort](a, b),
    );
  const { visible, pager } = usePages(
    "ck:tables",
    rows,
    JSON.stringify(filters),
  );
  const largest = Math.max(1, ...tables.map((item) => item.compressed));
  const fields: Field<Table>[] = [
    {
      id: "state",
      width: "14px",
      cell: (item) => {
        const [wrong] = issuesOf(item.key);
        return wrong ? (
          <Dot tone="failed" label={wrong.label} />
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
            {item.database}
            {issuesOf(item.key).length ? (
              <em className="rx-bad">
                {" · "}
                {issuesOf(item.key)
                  .map((issue) => issue.label)
                  .join(", ")}
              </em>
            ) : null}
          </small>
        </span>
      ),
    },
    {
      id: "engine",
      header: "Engine",
      width: "minmax(0, 200px)",
      cell: (item) => <span className="rx-engine">{item.engine}</span>,
    },
    {
      id: "rows",
      header: "Rows",
      width: "70px",
      sortable: true,
      cell: (item) => (item.rows ? count(item.rows) : "-"),
    },
    {
      id: "size",
      header: "On disk",
      width: "120px",
      sortable: true,
      cell: (item) =>
        item.compressed ? (
          <span className="rx-two">
            <span>{bytes(item.compressed)}</span>
            <Bar
              share={item.compressed / largest}
              label="Share of the largest table"
            />
          </span>
        ) : (
          "-"
        ),
    },
    {
      id: "ratio",
      header: "Compression",
      width: "96px",
      sortable: true,
      cell: (item) => times(ratio(item.uncompressed, item.compressed)) || "-",
    },
    {
      id: "parts",
      header: "Parts",
      width: "56px",
      sortable: true,
      cell: (item) => (
        <span className={partsShare(item.key) > 0.5 ? "rx-bad" : undefined}>
          {isMergeTree(item) ? partsOf(item).toLocaleString("en") : "-"}
        </span>
      ),
    },
  ];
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
          value={kind === "all" ? "" : kind}
          onChange={(next) => setFilters({ ...filters, kind: next || "all" })}
        />
        <Choice
          all="All databases"
          value={filters.database}
          options={databases.map((item) => item.name)}
          onChange={(database) => setFilters({ ...filters, database })}
        />
        <Choice
          all="Any engine"
          value={filters.engine}
          options={unique(tables.map((item) => item.engine))}
          onChange={(engine) => setFilters({ ...filters, engine })}
        />
      </Toolbar>
      <Panel flush>
        {kind === "materialized-view" ? (
          <ViewList items={visible} />
        ) : kind === "dictionary" ? (
          <DictionaryList items={visible} />
        ) : (
          <RecordTable
            className="ck-tables"
            items={visible}
            fields={fields}
            keyOf={(item) => item.key}
            to={(item) => tablePath(item.key)}
            sort={filters.sort}
            onSort={(sort) => setFilters({ ...filters, sort: sort as Sort })}
            minWidth={860}
          />
        )}
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() =>
              setFilters({
                ...filters,
                text: "",
                database: "",
                engine: "",
                kind: "all",
              })
            }
          />
        )}
      </Panel>
    </>
  );
}
