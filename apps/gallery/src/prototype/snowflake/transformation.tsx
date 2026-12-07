/* The scheduled work that builds data: tasks and dynamic tables. */
import { useState } from "react";
import {
  Choice,
  Empty,
  Search,
  Toolbar,
  unique,
  usePages,
  useRemembered,
} from "../shared/list";
import { type Field, RecordTable } from "../shared/record-table";
import { Dot } from "../shared/records";
import { RowControls } from "../shared/row";
import { Strip } from "../shared/strip";
import { stamp } from "../shared/time";
import { Panel, Tabs } from "../shared/ui";
import { Change, Header, objectPath, taskPath } from "./parts";
import {
  type DynamicTable,
  dynamicTables,
  type Task,
  tasks,
} from "./pipeline-data";
import { resultOf, stateOf, TaskActions } from "./task-actions";

export const runStrip = (history: readonly string[]) => (
  <Strip
    empty="No runs"
    summary={`Last ${history.length} runs, ${history.filter((run) => run === "FAILED").length} failed`}
    marks={history.map((run, at) => {
      const [tone, label] = resultOf[run as Task["result"]] ?? ["none", run];
      return { id: String(at), tone, tip: <strong>{label}</strong> };
    })}
  />
);

const after = (item: Task) =>
  item.deps.length
    ? `After ${item.deps.map((key) => key.split(".").pop()).join(", ")}`
    : (item.schedule?.replace("USING CRON ", "") ?? "");

const taskFields: Field<Task>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => <Dot tone={stateOf(item)[0]} label={stateOf(item)[1]} />,
  },
  {
    id: "name",
    header: "Task",
    width: "minmax(230px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.name}</strong>
        <small>
          {item.schema} · {after(item)}
        </small>
        {item.error ? <em title={item.error}>{item.error}</em> : null}
      </span>
    ),
  },
  {
    id: "state",
    header: "State",
    width: "170px",
    cell: (item) => (
      <span className="rx-two">
        <span>{stateOf(item)[1]}</span>
        <small>{stamp(item.last)}</small>
      </span>
    ),
  },
  {
    id: "history",
    header: "Recent runs",
    width: "130px",
    cell: (item) => runStrip(item.history),
  },
  {
    id: "actions",
    width: "104px",
    cell: (item) => (
      <RowControls>
        <TaskActions item={item} iconOnly />
      </RowControls>
    ),
  },
];

const needs = (item: Task) =>
  item.suspendedByFailures || item.result === "FAILED" ? 0 : 1;

function Tasks() {
  const [filters, setFilters] = useRemembered("sf:tasks", {
    text: "",
    graph: "",
  });
  const rows = tasks
    .filter(
      (item) =>
        (!filters.graph || item.graph === filters.graph) &&
        item.key.toLowerCase().includes(filters.text.toLowerCase()),
    )
    .sort((a, b) => needs(a) - needs(b));
  const { visible, pager } = usePages(
    "sf:tasks",
    rows,
    JSON.stringify(filters),
  );
  return (
    <>
      <Toolbar>
        <Search
          label="Search tasks"
          value={filters.text}
          onChange={(text) => setFilters({ ...filters, text })}
        />
        <Choice
          all="Every task graph"
          value={filters.graph}
          options={unique(tasks.map((item) => item.graph))}
          onChange={(graph) => setFilters({ ...filters, graph })}
        />
      </Toolbar>
      <Panel title="History covers 7 days" flush>
        <RecordTable
          className="sf-tasks"
          items={visible}
          fields={taskFields}
          keyOf={(item) => item.key}
          to={(item) => taskPath(item.key)}
          minWidth={840}
        />
        {rows.length ? (
          pager
        ) : (
          <Empty filtered onClear={() => setFilters({ text: "", graph: "" })} />
        )}
      </Panel>
    </>
  );
}

const refreshState: Record<DynamicTable["state"], [string, string]> = {
  SUCCEEDED: ["success", "Succeeded"],
  FAILED: ["failed", "Failed"],
  UPSTREAM_FAILED: ["failed", "Upstream failed"],
};

const dynamicFields: Field<DynamicTable>[] = [
  {
    id: "dot",
    width: "8px",
    cell: (item) => (
      <Dot
        tone={refreshState[item.state][0]}
        label={refreshState[item.state][1]}
      />
    ),
  },
  {
    id: "name",
    header: "Dynamic table",
    width: "minmax(240px, 1fr)",
    cell: (item) => (
      <span className="rx-two">
        <strong>{item.key.split(".").pop()}</strong>
        <small>
          {item.key.split(".").slice(0, -1).join(".")} · target lag{" "}
          {item.targetLag}
        </small>
        {item.error ? <em title={item.error}>{item.error}</em> : null}
      </span>
    ),
  },
  {
    id: "state",
    header: "Last refresh",
    width: "170px",
    cell: (item) => (
      <span className="rx-two">
        <span>{refreshState[item.state][1]}</span>
        <small>{stamp(item.last)}</small>
      </span>
    ),
  },
  {
    id: "history",
    header: "Recent refreshes",
    width: "130px",
    cell: (item) =>
      runStrip(item.history.map((ok) => (ok ? "SUCCEEDED" : "FAILED"))),
  },
  {
    id: "actions",
    width: "40px",
    cell: (item) => (
      <RowControls>
        <Change
          iconOnly
          icon="retry"
          label="Refresh dynamic table"
          title={`Refresh ${item.key}?`}
          description={`Runs a refresh on ${item.warehouse}, which uses credits.`}
        />
      </RowControls>
    ),
  },
];

export function Transformation({ query }: { query: URLSearchParams }) {
  const [tab, setTab] = useState(
    query.get("tab") === "Dynamic tables" ? "Dynamic tables" : "Tasks",
  );
  return (
    <>
      <Header art="lineage" title="Transformation" />
      <Tabs tabs={["Tasks", "Dynamic tables"]} value={tab} onChange={setTab} />
      {tab === "Tasks" ? (
        <Tasks />
      ) : (
        <Panel title="History covers 7 days" flush>
          <RecordTable
            className="sf-tasks"
            items={dynamicTables}
            fields={dynamicFields}
            keyOf={(item) => item.key}
            to={(item) => objectPath(item.key, "Refreshes")}
            minWidth={800}
          />
        </Panel>
      )}
    </>
  );
}
