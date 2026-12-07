/* One object: what it is made of, what serves it and what is wrong with it. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { ColumnsPanel } from "../shared/column-table";
import { bytes, count } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import { CodePanel, DataPreview } from "../shared/record-parts";
import { type Field, RecordTable } from "../shared/record-table";
import { Pill, Tiles } from "../shared/records";
import { stamp } from "../shared/time";
import { Act, go, Panel, Tabs } from "../shared/ui";
import {
  type Column,
  type Constraint,
  ddlOf,
  deadShare,
  type Index,
  type Item,
  itemByKey,
  items,
  problemsOf,
} from "./catalog-data";
import { Header, objectPath, sqlPath } from "./parts";

const storage: Field<Column>[] = [
  {
    id: "width",
    header: "Avg width",
    width: "90px",
    cell: (column) => (column.width ? `${column.width} B` : "-"),
  },
  {
    id: "toast",
    header: "Storage",
    width: "90px",
    cell: (column) => column.toast,
  },
];

const indexFields: Field<Index>[] = [
  {
    id: "name",
    header: "Index",
    width: "minmax(260px, 1fr)",
    cell: (index) => (
      <span className="rx-two">
        <span className="rx-field-name">
          <strong>{index.name}</strong>
          {index.primary ? <b>Primary key</b> : null}
        </span>
        <small title={index.definition}>{index.definition}</small>
      </span>
    ),
  },
  {
    id: "valid",
    header: "State",
    width: "90px",
    cell: (index) => (
      <Pill
        tone={index.valid ? "success" : "failed"}
        label={index.valid ? "Valid" : "Invalid"}
      />
    ),
  },
  {
    id: "size",
    header: "Size",
    width: "90px",
    cell: (index) => (index.size ? bytes(index.size) : "-"),
  },
  {
    id: "scans",
    header: "Scans",
    width: "80px",
    cell: (index) =>
      index.scans ? count(index.scans) : <span className="rx-bad">None</span>,
  },
  {
    id: "actions",
    width: "40px",
    cell: (index) => (
      <Act
        iconOnly
        icon="retry"
        label="Rebuild index"
        title={`Rebuild ${index.name}?`}
        description="Runs REINDEX INDEX CONCURRENTLY, which lets reads and writes go on while it builds a new copy."
      />
    ),
  },
];

const constraintFields: Field<Constraint>[] = [
  {
    id: "name",
    header: "Constraint",
    width: "minmax(200px, 1fr)",
    cell: (item) => <strong>{item.name}</strong>,
  },
  { id: "type", header: "Type", width: "110px", cell: (item) => item.type },
  {
    id: "definition",
    header: "Definition",
    width: "minmax(260px, 1.6fr)",
    cell: (item) => (
      <code className="rx-engine" title={item.definition}>
        {item.definition}
      </code>
    ),
  },
];

function Constraints({ item }: { item: Item }) {
  return (
    <>
      <Panel flush>
        <RecordTable
          items={item.constraints}
          fields={constraintFields}
          keyOf={(entry) => entry.name}
          minWidth={640}
        />
      </Panel>
      {item.referencedBy.length ? (
        <Panel title="Referenced by">
          <div className="pg-links">
            {item.referencedBy.map((name) => (
              <button
                type="button"
                className="ax-link"
                key={name}
                onClick={() => go(objectPath(`${item.database}.${name}`))}
              >
                {name}
              </button>
            ))}
          </div>
        </Panel>
      ) : null}
    </>
  );
}

function Partitions({ item }: { item: Item }) {
  const most = Math.max(1, ...item.partitions.map((entry) => entry.size));
  return (
    <Panel flush>
      <RecordTable
        items={item.partitions}
        fields={[
          {
            id: "name",
            header: "Partition",
            width: "minmax(220px, 1fr)",
            cell: (entry) => (
              <span className="rx-two">
                <strong>{entry.name}</strong>
                <small>{entry.bounds}</small>
              </span>
            ),
          },
          {
            id: "rows",
            header: "Rows",
            width: "100px",
            cell: (entry) => `≈ ${count(entry.rows)}`,
          },
          {
            id: "size",
            header: "Total size",
            width: "minmax(140px, 0.6fr)",
            cell: (entry) => (
              <span className="rx-two">
                <span>{bytes(entry.size)}</span>
                <span className="pg-meter">
                  <i style={{ width: `${(entry.size / most) * 100}%` }} />
                </span>
              </span>
            ),
          },
        ]}
        keyOf={(entry) => entry.name}
        minWidth={560}
      />
    </Panel>
  );
}

function Maintenance({ item }: { item: Item }) {
  const vacuum = item.vacuum;
  if (!vacuum) return null;
  const when = (date?: Date) => (date ? stamp(date) : "Never");
  return (
    <>
      <Tiles
        items={[
          {
            label: "Dead rows",
            value: `${(deadShare(item) * 100).toFixed(1)}%`,
            note: `${count(vacuum.dead)} dead, ${count(vacuum.live)} live`,
          },
          { label: "Last vacuum", value: when(vacuum.lastVacuum) },
          { label: "Last autovacuum", value: when(vacuum.lastAutovacuum) },
          { label: "Last analyze", value: when(vacuum.lastAnalyze) },
        ]}
      />
      <div className="rx-views">
        <Act
          icon="bolt"
          label="Vacuum"
          title={`Vacuum ${item.schema}.${item.name}?`}
          description="Marks the space of dead rows as free to reuse. Reads and writes go on; it adds load while it runs."
        />
        <Act
          icon="retry"
          label="Analyze"
          title={`Analyze ${item.schema}.${item.name}?`}
          description="Refreshes the statistics the planner uses."
        />
      </div>
    </>
  );
}

function Lineage({ item }: { item: Item }) {
  const readers = items.filter((other) => other.reads.includes(item.key));
  const column = (title: string, keys: string[], none: string) => (
    <Panel title={title}>
      <div className="pg-links">
        {keys.map((key) => (
          <button
            type="button"
            className="ax-link"
            key={key}
            onClick={() => go(objectPath(key, "Lineage"))}
          >
            {itemByKey.has(key) ? key.slice(item.database.length + 1) : key}
          </button>
        ))}
        {keys.length ? null : <p className="ax-muted">{none}</p>}
      </div>
    </Panel>
  );
  return (
    <div className="rx-columns">
      {item.reads.length ? column("Reads", item.reads, "Nothing.") : null}
      {column(
        "Read by",
        readers.map((other) => other.key),
        "No view reads it.",
      )}
    </div>
  );
}

function tabsOf(item: Item) {
  if (item.kind === "sequence" || item.kind === "function") return ["DDL"];
  const stored = item.kind === "table" || item.kind === "matview";
  const read = items.some((other) => other.reads.includes(item.key));
  return [
    "Columns",
    "Data",
    ...(stored || item.kind === "partitioned" ? ["Indexes"] : []),
    ...(item.constraints.length || item.referencedBy.length
      ? ["Constraints"]
      : []),
    ...(item.partitions.length ? ["Partitions"] : []),
    ...(item.vacuum && item.kind !== "partitioned" ? ["Vacuum"] : []),
    ...(item.reads.length || read ? ["Lineage"] : []),
    "DDL",
  ];
}

export function ObjectPage({
  item,
  query,
}: {
  item: Item;
  query: URLSearchParams;
}) {
  const tabs = tabsOf(item);
  const wanted = query.get("tab") ?? "";
  const [tab, setTab] = useState(
    tabs.includes(wanted) ? wanted : (tabs[0] as string),
  );
  return (
    <>
      <Header
        art="tables"
        title={item.name}
        crumbs={[
          ["Catalog", "/catalog"],
          [
            `${item.database}.${item.schema}`,
            `/catalog?database=${item.database}&schema=${item.schema}`,
          ],
        ]}
      />
      {problemsOf(item).map((problem) => (
        <div className="rx-issue" role="alert" key={problem.label}>
          <Glyph name="alert" size={16} />
          <div>
            <strong>{problem.label}</strong>
            <code>{problem.cause}</code>
          </div>
          {tab === problem.tab ? null : (
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={() => setTab(problem.tab)}
            >
              Open
            </Button>
          )}
        </div>
      ))}
      {tabs.length > 1 ? (
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
      ) : null}
      {tab === "Columns" ? (
        <ColumnsPanel
          table={item.key}
          rows={item.rows || undefined}
          columns={item.columns}
          storage={item.kind === "table" ? storage : []}
        />
      ) : null}
      {tab === "Data" ? (
        <DataPreview
          columns={item.columns}
          onOpen={() =>
            go(
              sqlPath(`SELECT *\nFROM ${item.schema}.${item.name}\nLIMIT 100;`),
            )
          }
        />
      ) : null}
      {tab === "Indexes" ? (
        <Panel flush>
          {item.indexes.length ? (
            <RecordTable
              className="pg-indexes"
              items={item.indexes}
              fields={indexFields}
              keyOf={(index) => index.name}
              minWidth={660}
            />
          ) : (
            <p className="ax-muted rx-pad">No indexes.</p>
          )}
        </Panel>
      ) : null}
      {tab === "Constraints" ? <Constraints item={item} /> : null}
      {tab === "Partitions" ? <Partitions item={item} /> : null}
      {tab === "Vacuum" ? <Maintenance item={item} /> : null}
      {tab === "Lineage" ? <Lineage item={item} /> : null}
      {tab === "DDL" ? (
        <CodePanel
          title="Definition"
          what="Definition"
          text={ddlOf(item)}
          tall
        />
      ) : null}
    </>
  );
}
