/* Files on their way in: what was loaded, and the pipes that load by themselves. */
import { Button } from "@northgraindata/dsui-ui";
import { useState } from "react";
import { count } from "../shared/format";
import { Glyph } from "../shared/glyphs";
import {
  Choice,
  Empty,
  Search,
  Segments,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { LoadData } from "../shared/load-data";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot, Pill } from "../shared/records";
import { RowControls } from "../shared/row";
import { sampleRows } from "../shared/sample";
import { stamp, stampSeconds } from "../shared/time";
import { Panel, Tabs } from "../shared/ui";
import { READ_ONLY, readOnly } from "./access";
import { items } from "./catalog-data";
import { Change, Header, objectPath } from "./parts";
import {
  failedLoads,
  type Load,
  loads,
  type Pipe,
  pipes,
  stageFiles,
} from "./pipeline-data";

const pipeState = (state: string): [tone: string, label: string] => {
  if (state === "RUNNING") return ["success", "Running"];
  if (state === "PAUSED") return ["none", "Paused"];
  // Any other state means that nothing is being loaded.
  const words = state.toLowerCase().replaceAll("_", " ");
  return ["failed", words.charAt(0).toUpperCase() + words.slice(1)];
};

const loadFields: Field<Load>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => (
      <Dot
        tone={item.status === "Loaded" ? "success" : "failed"}
        label={item.status}
      />
    ),
  },
  {
    id: "at",
    header: "Loaded",
    width: "130px",
    cell: (item) => <span className="rx-time">{stampSeconds(item.at)}</span>,
  },
  {
    id: "file",
    header: "File",
    width: "minmax(220px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <code title={item.file}>{item.file}</code>
        {item.error ? <em title={item.error}>{item.error}</em> : null}
      </span>
    ),
  },
  {
    id: "table",
    header: "Into",
    width: "minmax(180px, 0.7fr)",
    cell: (item) => (
      <span className="rx-two">
        <span>{item.table}</span>
        <small>{item.pipe?.split(".").pop() ?? "COPY INTO"}</small>
      </span>
    ),
  },
  {
    id: "rows",
    header: "Rows",
    width: "76px",
    cell: (item) => (item.rows ? count(item.rows) : "-"),
  },
];

function CopyHistory({ failedOnly }: { failedOnly: boolean }) {
  const [filters, setFilters] = useRemembered("sf:loads", {
    text: "",
    table: "",
    show: "all",
  });
  const [handed, setHanded] = useState(failedOnly ? "failed" : undefined);
  const show = handed ?? filters.show;
  const rows = loads.filter(
    (item) =>
      (show === "all" || item.status !== "Loaded") &&
      (!filters.table || item.table === filters.table) &&
      item.file.toLowerCase().includes(filters.text.toLowerCase()),
  );
  const { visible, pager } = usePages(
    "sf:loads",
    rows,
    JSON.stringify([filters, show]),
  );
  return (
    <>
      <Toolbar>
        <Segments
          label="Show"
          value={show}
          onChange={(next) => {
            setHanded(undefined);
            setFilters({ ...filters, show: next });
          }}
          options={[
            { value: "all", label: "All" },
            {
              value: "failed",
              label: "Failed",
              tone: failedLoads.length ? "failed" : undefined,
              count: failedLoads.length,
            },
          ]}
        />
        <Search
          label="Search files"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Any table"
          value={filters.table}
          options={unique(loads.map((item) => item.table))}
          onChange={(table) => setFilters({ ...filters, table })}
        />
      </Toolbar>
      <Panel title="Last 14 days" flush>
        <RecordTable
          className="sf-loads"
          items={visible}
          fields={loadFields}
          keyOf={(item) => item.id}
          to={(item) => objectPath(item.table)}
          minWidth={780}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty
            filtered
            onClear={() => {
              setHanded(undefined);
              setFilters({ text: "", table: "", show: "all" });
            }}
          />
        )}
      </Panel>
    </>
  );
}

const pipeFields: Field<Pipe>[] = [
  {
    id: "name",
    header: "Pipe",
    width: "minmax(240px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.key}</strong>
        <small>
          From @{item.stage} into {item.table}
        </small>
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "210px",
    cell: (item) => {
      const [tone, label] = pipeState(item.state);
      return <Pill tone={tone} label={label} />;
    },
  },
  {
    id: "pending",
    header: "Files waiting",
    width: "110px",
    cell: (item) => item.pending.toLocaleString("en"),
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) => (
      <RowControls>
        {item.state === "PAUSED" ? (
          <Change
            iconOnly
            icon="play"
            label="Resume pipe"
            title={`Resume ${item.key}?`}
            description="It loads waiting files again."
          />
        ) : (
          <Change
            iconOnly
            icon="pause"
            label="Pause pipe"
            title={`Pause ${item.key}?`}
            description="Loading stops. New files keep joining its queue."
          />
        )}
      </RowControls>
    ),
  },
];

const loadable = (path: string) =>
  /\.(csv|tsv|parquet|json|ndjson|avro|orc)(\.gz)?$/i.test(path);

const source = {
  files: stageFiles,
  root: "",
  rootLabel: "Stages",
  placeholder: "Choose below, or type @stage/path",
  accepts: loadable,
  describe: () => [
    { name: "ORDER_ID", type: "NUMBER(38,0)" },
    { name: "CUSTOMER_ID", type: "NUMBER(38,0)" },
    { name: "ORDER_DATE", type: "DATE" },
    { name: "STATUS", type: "VARCHAR" },
  ],
  exists: (path: string) => stageFiles.some((file) => file.path === path),
  missing: (path: string) => `No file was found at '${path}'.`,
};

const schemas = unique(items.map((item) => `${item.database}.${item.schema}`));

export function Ingestion({ query }: { query: URLSearchParams }) {
  const [tab, setTab] = useState(
    query.get("tab") === "Pipes" ? "Pipes" : "Copy history",
  );
  const [loading, setLoading] = useState(false);
  return (
    <>
      <Header
        art="artifacts"
        title="Ingestion"
        actions={
          <Button
            type="button"
            aria-disabled={readOnly}
            title={readOnly ? READ_ONLY : undefined}
            onClick={() => (readOnly ? undefined : setLoading(true))}
          >
            <Glyph name="plus" />
            Load data
          </Button>
        }
      />
      <Tabs tabs={["Copy history", "Pipes"]} value={tab} onChange={setTab} />
      {tab === "Copy history" ? (
        <CopyHistory failedOnly={query.get("show") === "failed"} />
      ) : (
        <Panel flush>
          <RecordTable
            className="sf-pipes"
            items={[...pipes].sort(
              (a, b) =>
                Number(pipeState(b.state)[0] === "failed") -
                Number(pipeState(a.state)[0] === "failed"),
            )}
            fields={pipeFields}
            keyOf={(item) => item.key}
            to={(item) => objectPath(item.table)}
            minWidth={660}
          />
        </Panel>
      )}
      {loading ? (
        <LoadData
          source={source}
          schemas={schemas}
          initialSchema="SANDBOX.ANNA"
          qualify={(schema, table) => `${schema}.${table.toUpperCase()}`}
          cost="Previewing and loading run on DEV_WH, which resumes if it is suspended."
          onClose={() => setLoading(false)}
        />
      ) : null}
    </>
  );
}
