/* One table: what its columns cost, how its parts stand and what depends on it. */
import { Button } from "@northgraindata/dsui-ui";
import { useMemo, useState } from "react";
import { Glyph } from "../shared/glyphs";
import { usePages } from "../shared/list";
import { Row, RowControls } from "../shared/row";
import { Source } from "../shared/source";
import { stamp } from "../shared/time";
import { go, Panel, Tabs } from "../shared/ui";
import { ResultGrid } from "../shared/workbench";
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
import { bytes, count, millis, ratio, times } from "./format";
import { issuesOf, tablePath } from "./issues";
import { MutationList } from "./mutation";
import { mutations, server, viewFailures } from "./ops";
import {
  Bar,
  Change,
  copy,
  Granules,
  Header,
  oneLine,
  sqlPath,
  TypedConfirm,
} from "./parts";
import { sampleRows } from "./sample";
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

function Columns({ table }: { table: Table }) {
  const [bySize, setBySize] = useState(table.compressed > 0);
  const columns = bySize
    ? [...table.columns].sort((a, b) => b.compressed - a.compressed)
    : table.columns;
  const keys = [
    ["Partition by", table.partitionBy],
    ["Order by", table.orderBy],
    ["TTL", table.ttl],
  ].filter(([, value]) => value);
  return (
    <>
      {keys.length ? (
        <dl className="ck-keys">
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
      <Panel flush>
        <div
          className="ax-table ck-fields"
          data-sized={table.compressed > 0}
          data-dsui-scroll
        >
          <div className="ax-thead">
            <button
              type="button"
              aria-pressed={!bySize}
              onClick={() => setBySize(false)}
            >
              Column
              {bySize ? null : <Glyph name="down" size={11} />}
            </button>
            <span>Type</span>
            {table.compressed ? (
              <>
                <button
                  type="button"
                  aria-pressed={bySize}
                  onClick={() => setBySize(true)}
                >
                  Share of the table on disk
                  {bySize ? <Glyph name="down" size={11} /> : null}
                </button>
                <span>On disk</span>
                <span>Uncompressed</span>
                <span>Ratio</span>
              </>
            ) : null}
          </div>
          {columns.map((column) => {
            const share = column.compressed / Math.max(1, table.compressed);
            return (
              <div className="ax-tr ax-tr-static" key={column.name}>
                <span className="ck-two">
                  <span className="ck-field-name">
                    <code>{column.name}</code>
                    {keyRole(table, column).map((role) => (
                      <b key={role}>{role}</b>
                    ))}
                  </span>
                  {column.comment ? <small>{column.comment}</small> : null}
                </span>
                <span className="ck-two">
                  <code className="ck-type">{column.type}</code>
                  {column.codec ? <small>CODEC({column.codec})</small> : null}
                </span>
                {table.compressed ? (
                  <>
                    <span className="ck-share">
                      <Bar share={share} label="Share of the table" />
                      <small>
                        {share < 0.001
                          ? "<0.1%"
                          : `${(share * 100).toFixed(1)}%`}
                      </small>
                    </span>
                    <span>{bytes(column.compressed)}</span>
                    <span>{bytes(column.uncompressed)}</span>
                    <span>
                      {times(ratio(column.uncompressed, column.compressed))}
                    </span>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      </Panel>
    </>
  );
}

function Data({ table }: { table: Table }) {
  const preview = useMemo(
    () => ({
      columns: table.columns.map((column) => column.name),
      types: table.columns.map((column) => column.type),
      rows: sampleRows(table.columns, 100),
    }),
    [table],
  );
  return (
    <Panel
      title="First 100 rows"
      aside={
        <Button
          variant="secondary"
          size="small"
          onClick={() => go(sqlPath(selectFrom(table)))}
        >
          Open in SQL
        </Button>
      }
      flush
    >
      <div className="ck-preview">
        <ResultGrid {...preview} />
      </div>
    </Panel>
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
              <span className="ck-share">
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
                    partition.parts >= server.delayAt ? "ck-bad" : undefined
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
            <span className="ck-two">
              <code>{oneLine(item.sample)}</code>
              <small>{item.user}</small>
            </span>
            <span className="ck-two">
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
            <p className="ck-bad">{failure.count} failed runs</p>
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
          ["Tables", "/tables"],
          [table.database, `/tables?database=${table.database}`],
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
        <div className="ck-issue" role="alert" key={issue.id}>
          <Glyph name="alert" size={16} />
          <div>
            <strong>{issue.label}</strong>
            <code>{issue.cause}</code>
          </div>
          {issue.path.startsWith(`/tables/${table.key}`) ? null : (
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
      {tab === "Data" ? <Data table={table} /> : null}
      {tab === "Partitions" ? <Partitions table={table} /> : null}
      {tab === "Mutations" ? <Rewrites table={table} /> : null}
      {tab === "Queries" ? <Queried table={table} /> : null}
      {tab === "Lineage" ? <Lineage table={table} /> : null}
      {tab === "DDL" ? (
        <Panel
          title="CREATE statement"
          aside={
            <Button
              variant="ghost"
              size="small"
              onClick={() => copy(ddl, "Statement")}
            >
              <Glyph name="copy" size={13} />
              Copy
            </Button>
          }
          flush
        >
          <div className="ck-code" data-tall="true">
            <Source name="create.sql" text={ddl} />
          </div>
        </Panel>
      ) : null}
    </>
  );
}
