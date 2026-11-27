/* Every table in one list, because a catalog is too long for a tree. */
import { useState } from "react";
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
import { Row } from "../shared/row";
import { Panel } from "../shared/ui";
import {
  databases,
  isMergeTree,
  type Kind,
  partsOf,
  type Table,
  tables,
} from "./catalog";
import { bytes, count, ratio, times } from "./format";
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
  const column = (id: Sort, label: string) => (
    <button
      type="button"
      aria-pressed={filters.sort === id}
      onClick={() => setFilters({ ...filters, sort: id })}
    >
      {label}
      {filters.sort === id ? <Glyph name="down" size={11} /> : null}
    </button>
  );
  return (
    <>
      <Header art="tables" title="Tables" />
      <Toolbar>
        <Search
          label="Search tables"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="All types"
          value={kind === "all" ? "" : kind}
          options={[]}
          rich={{
            allIcon: <Glyph name="layers" size={14} />,
            options: Object.entries(kinds).map(([value, [label, icon]]) => ({
              value,
              label,
              icon: <Glyph name={icon} size={14} />,
            })),
          }}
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
          <div className="ax-table ck-tables" data-dsui-scroll>
            <div className="ax-thead">
              <span />
              {column("name", "Table")}
              <span>Engine</span>
              {column("rows", "Rows")}
              {column("size", "On disk")}
              {column("ratio", "Compression")}
              {column("parts", "Parts")}
            </div>
            {visible.map((item) => {
              const wrong = issuesOf(item.key);
              return (
                <Row key={item.key} to={tablePath(item.key)}>
                  {wrong.length ? (
                    <Dot tone="failed" label={wrong[0]?.label ?? ""} />
                  ) : (
                    <span className="ck-kind" title={kinds[item.kind][0]}>
                      <Glyph name={kinds[item.kind][1]} size={13} />
                    </span>
                  )}
                  <span className="ck-two">
                    <strong>{item.name}</strong>
                    <small>
                      {item.database}
                      {wrong.length ? (
                        <em className="ck-bad">
                          {" · "}
                          {wrong.map((issue) => issue.label).join(", ")}
                        </em>
                      ) : null}
                    </small>
                  </span>
                  <span className="ck-engine">{item.engine}</span>
                  <span>{item.rows ? count(item.rows) : "-"}</span>
                  {item.compressed ? (
                    <span className="ck-two">
                      <span>{bytes(item.compressed)}</span>
                      <Bar
                        share={item.compressed / largest}
                        label="Share of the largest table"
                      />
                    </span>
                  ) : (
                    <span>-</span>
                  )}
                  <span>
                    {times(ratio(item.uncompressed, item.compressed)) || "-"}
                  </span>
                  <span
                    className={
                      partsShare(item.key) > 0.5 ? "ck-bad" : undefined
                    }
                  >
                    {isMergeTree(item)
                      ? partsOf(item).toLocaleString("en")
                      : "-"}
                  </span>
                </Row>
              );
            })}
          </div>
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
