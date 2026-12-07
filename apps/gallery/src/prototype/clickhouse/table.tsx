/* One table: what its columns cost, how its parts stand and what depends on it. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { ColumnsPanel } from "../shared/column-table";
import { bytes, count, millis, ratio, times } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { usePages } from "../shared/list";
import { CodePanel, DataPreview } from "../shared/record-parts";
import type { Field } from "../shared/record-table";
import { Row, RowControls } from "../shared/row";
import { stamp } from "../shared/time";
import { go, Panel, Tabs } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";
import { patterns } from "./activity";
import {
  type Column,
  ddlOf,
  isMergeTree,
  partsOf,
  type Table,
  tableByKey,
  tables,
} from "./catalog";
import { issuesOf, tablePath } from "./issues";
import { MutationList } from "./mutation";
import { mutations, server, viewFailures } from "./ops";
import {
  Bar,
  Change,
  Granules,
  Header,
  oneLine,
  sqlPath,
  TypedConfirm,
} from "./parts";
import { kinds } from "./tables";

function keyRole(table: Table, column: Column) {
  const used = (expression = "") =>
    new RegExp(`\\b${column.name}\\b`).test(expression);
  return [
    used(table.orderBy) ? "Sorting key" : "",
    used(table.partitionBy) ? "Partition" : "",
    used(table.ttl) ? "TTL" : "",
  ].filter(Boolean);
}

/** What the sorting key, partitioning and expiry are made of. */
const columnRow = (table: Table, column: Column) => ({
  ...column,
  badges: keyRole(table, column),
  typeNote: column.codec ? `CODEC(${column.codec})` : undefined,
});
type SizedColumn = ReturnType<typeof columnRow>;

function sizeFields(table: Table): Field<SizedColumn>[] {
  const shareOf = (column: SizedColumn) =>
    column.compressed / Math.max(1, table.compressed);
  return [
    {
      id: "size",
      header: "Share on disk",
      width: "minmax(130px, 0.7fr)",
      sortable: true,
      cell: (column) => (
        <span className="rx-share">
          <Bar share={shareOf(column)} label="Share of the table" />
          <small>
            {shareOf(column) < 0.001
              ? "<0.1%"
              : `${(shareOf(column) * 100).toFixed(1)}%`}
          </small>
        </span>
      ),
    },
    {
      id: "compressed",
      header: "On disk",
      width: "76px",
      cell: (column) => bytes(column.compressed),
    },
    {
      id: "uncompressed",
      header: "Raw",
      width: "76px",
      cell: (column) => bytes(column.uncompressed),
    },
    {
      id: "ratio",
      header: "Ratio",
      width: "46px",
      cell: (column) => times(ratio(column.uncompressed, column.compressed)),
    },
  ];
}

function Columns({ table }: { table: Table }) {
  const [sort, setSort] = useState(table.compressed > 0 ? "size" : "name");
  const columns = table.columns.map((column) => columnRow(table, column));
  if (sort === "size") columns.sort((a, b) => b.compressed - a.compressed);
  const keys = [
    ["Partition by", table.partitionBy],
    ["Order by", table.orderBy],
    ["TTL", table.ttl],
  ].filter(([, value]) => value);
  return (
    <>
      {keys.length ? (
        <dl className="rx-keys">
          {keys.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <code>{value}</code>
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <ColumnsPanel
        className="ck-fields"
        table={table.key}
        rows={table.rows || undefined}
        columns={columns}
        storage={table.compressed ? sizeFields(table) : []}
        sort={sort}
        onSort={setSort}
        sortableName={table.compressed > 0}
      />
    </>
  );
}

function Partitions({ table }: { table: Table }) {
  const [dropping, setDropping] = useState("");
  const { visible, pager } = usePages(
    `ck:partitions:${table.key}`,
    table.partitions,
    table.key,
  );
  return (
    <Panel flush>
      <div className="ax-table ck-partitions" data-dsui-scroll>
        <div className="ax-thead">
          <span>Partition</span>
          <span>
            Active parts, rejected at {server.throwAt.toLocaleString("en")}
          </span>
          <span>Rows</span>
          <span>On disk</span>
          <span>Last change</span>
          <span />
        </div>
        {visible.map((partition) => {
          const share = partition.parts / server.throwAt;
          return (
            <div className="ax-tr ax-tr-static" key={partition.id}>
              <code>{partition.id}</code>
              <span className="rx-share">
                <Bar
                  share={share}
                  tone={
                    partition.parts >= server.delayAt
                      ? "bad"
                      : share > 0.1
                        ? "warn"
                        : "good"
                  }
                  label={`${partition.parts} of ${server.throwAt} parts`}
                />
                <small
                  className={
                    partition.parts >= server.delayAt ? "rx-bad" : undefined
                  }
                >
                  {partition.parts.toLocaleString("en")}
                </small>
              </span>
              <span>{count(partition.rows)}</span>
              <span>{bytes(partition.bytes)}</span>
              <span>{stamp(partition.modified)}</span>
              <span className="ax-row-actions">
                <Change
                  iconOnly
                  icon="bolt"
                  label="Optimize partition"
                  title={`Optimize partition ${partition.id}?`}
                  description="Runs OPTIMIZE … FINAL, which rewrites every part in the partition. It reads and writes all of its data."
                />
                <Change
                  iconOnly
                  icon="upload"
                  label="Detach partition"
                  title={`Detach partition ${partition.id}?`}
                  description="Its rows leave the table at once. The parts stay on disk and can be attached again."
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Drop partition"
                  title={readOnly ? READ_ONLY : "Drop partition"}
                  aria-disabled={readOnly}
                  onClick={() =>
                    readOnly ? undefined : setDropping(partition.id)
                  }
                >
                  <Glyph name="trash" />
                </Button>
              </span>
            </div>
          );
        })}
      </div>
      {pager}
      {dropping ? (
        <TypedConfirm
          title={`Drop partition ${dropping}?`}
          description="Its rows are deleted. This cannot be undone."
          expected={dropping}
          confirm="Drop partition"
          onClose={() => setDropping("")}
        />
      ) : null}
    </Panel>
  );
}

function Rewrites({ table }: { table: Table }) {
  const own = mutations.filter((item) => item.table === table.key);
  const { visible, pager } = usePages(
    `ck:rewrites:${table.key}`,
    own,
    table.key,
  );
  return (
    <Panel flush>
      <MutationList items={visible} table={false} />
      {pager}
    </Panel>
  );
}

function Queried({ table }: { table: Table }) {
  const rows = patterns
    .filter((item) => item.tables.includes(table.key))
    .sort((a, b) => b.runs * b.p50 - a.runs * a.p50);
  if (!rows.length)
    return (
      <Panel>
        <p className="ax-muted">
          No query in the last 24 hours used this table.
        </p>
      </Panel>
    );
  return (
    <Panel flush>
      <div className="ax-table ck-patterns" data-dsui-scroll>
        <div className="ax-thead">
          <span>Query, last 24 hours</span>
          <span>Runs</span>
          <span>p50</span>
          <span>p95</span>
          <span>Total time</span>
          <span>Index use</span>
        </div>
        {rows.map((item) => (
          <Row key={item.hash} to={`/queries/patterns/${item.hash}`}>
            <span className="rx-two">
              <code>{oneLine(item.sample)}</code>
              <small>{item.user}</small>
            </span>
            <span className="rx-two">
              <span>{count(item.runs)}</span>
              {item.failed ? <em>{count(item.failed)} failed</em> : null}
            </span>
            <span>{millis(item.p50)}</span>
            <span>{millis(item.p95)}</span>
            <span>{millis(item.runs * item.p50)}</span>
            <Granules marks={item.marks} />
          </Row>
        ))}
      </div>
    </Panel>
  );
}

/** What reads a table: materialized views on insert, and views when queried. */
const readersOf = (key: string) =>
  tables.filter((item) => item.reads.includes(key));
const writersOf = (key: string) => tables.filter((item) => item.writes === key);

function Node({ item, current }: { item: Table; current?: boolean }) {
  const failing = issuesOf(item.key).length > 0;
  return (
    <button
      type="button"
      className="ck-node"
      aria-current={current ? "true" : undefined}
      data-failing={failing}
      onClick={() => go(tablePath(item.key, "Lineage"))}
    >
      <Glyph name={kinds[item.kind][1]} size={13} />
      <span>
        <strong>{item.name}</strong>
        <small>
          {item.database} · {item.engine}
        </small>
      </span>
    </button>
  );
}

function Lineage({ table }: { table: Table }) {
  const found = (keys: readonly (string | undefined)[]) =>
    keys.flatMap((key) => tableByKey.get(key ?? "") ?? []);
  // One step each way: what this is filled from, and what it fills.
  const upstream = [...writersOf(table.key), ...found(table.reads)];
  const downstream = [...readersOf(table.key), ...found([table.writes])];
  const column = (title: string, items: Table[], empty: string) => (
    <section>
      <h3>{title}</h3>
      {items.length ? (
        items.map((item) => <Node key={item.key} item={item} />)
      ) : (
        <p>{empty}</p>
      )}
    </section>
  );
  const failure = viewFailures.find((item) => item.view === table.key);
  const derived = table.kind === "view" || table.kind === "materialized-view";
  return (
    <Panel>
      <div className="ck-lineage">
        {derived
          ? column("Reads", upstream, "Nothing.")
          : column("Filled by", upstream, "No materialized view writes here.")}
        <span aria-hidden="true">
          <Glyph name="arrow" size={18} />
        </span>
        <section>
          <h3>This</h3>
          <Node item={table} current />
          {table.kind === "materialized-view" ? (
            <p>Runs on every insert into {table.reads[0]}.</p>
          ) : null}
          {failure ? (
            <p className="rx-bad">{failure.count} failed runs</p>
          ) : null}
        </section>
        <span aria-hidden="true">
          <Glyph name="arrow" size={18} />
        </span>
        {table.kind === "materialized-view"
          ? column("Writes to", downstream, "Nothing.")
          : column("Read by", downstream, "No view reads it.")}
      </div>
    </Panel>
  );
}

const selectFrom = (table: Table) => `SELECT *\nFROM ${table.key}\nLIMIT 100;`;

export function TablePage({
  table,
  query,
}: {
  table: Table;
  query: URLSearchParams;
}) {
  const tabs = [
    "Columns",
    ...(table.kind === "view" || table.kind === "table" ? ["Data"] : []),
    ...(isMergeTree(table) ? ["Partitions"] : []),
    ...(mutations.some((item) => item.table === table.key)
      ? ["Mutations"]
      : []),
    "Queries",
    "Lineage",
    "DDL",
  ];
  const wanted = query.get("tab") ?? "";
  const [tab, setTab] = useState(tabs.includes(wanted) ? wanted : "Columns");
  const wrong = issuesOf(table.key);
  const ddl = ddlOf(table);
  return (
    <>
      <Header
        art="tables"
        title={table.name}
        crumbs={[
          ["Catalog", "/catalog"],
          [table.database, `/catalog?database=${table.database}`],
        ]}
        actions={
          table.kind === "dictionary" ? (
            <Change
              icon="retry"
              label="Reload"
              title={`Reload ${table.key}?`}
              description="Runs SYSTEM RELOAD DICTIONARY."
            />
          ) : undefined
        }
      />
      {wrong.map((issue) => (
        <div className="rx-issue" role="alert" key={issue.id}>
          <Glyph name="alert" size={16} />
          <div>
            <strong>{issue.label}</strong>
            <code>{issue.cause}</code>
          </div>
          {issue.path.startsWith(`/catalog/${table.key}`) ? null : (
            <Button
              variant="secondary"
              size="small"
              onClick={() => go(issue.path)}
            >
              Open
            </Button>
          )}
        </div>
      ))}
      <Tabs tabs={tabs} value={tab} onChange={setTab} />
      {tab === "Columns" ? <Columns table={table} /> : null}
      {tab === "Data" ? (
        <DataPreview
          columns={table.columns}
          onOpen={() => go(sqlPath(selectFrom(table)))}
        />
      ) : null}
      {tab === "Partitions" ? <Partitions table={table} /> : null}
      {tab === "Mutations" ? <Rewrites table={table} /> : null}
      {tab === "Queries" ? <Queried table={table} /> : null}
      {tab === "Lineage" ? <Lineage table={table} /> : null}
      {tab === "DDL" ? (
        <CodePanel title="CREATE statement" what="Statement" text={ddl} tall />
      ) : null}
    </>
  );
}
