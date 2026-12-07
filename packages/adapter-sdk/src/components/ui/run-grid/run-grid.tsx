/* A pipeline's runs, the chosen one, and a task's log. */
import { Tooltip } from "@northgraindata/dsui-ui";
import { useEffect, useState } from "react";
import type { DataSource } from "../../../resource";
import type {
  RunGridData,
  RunGridLinks,
  RunGridProps,
  RunGridRun,
} from "../../primitives/run-grid";
import type { TableRowAction } from "../../primitives/table";
import { type ComponentProps, componentProps } from "../../runtime";
import { WorkbenchIcon } from "../icons";
import { useDisplayPreferences } from "../preferences";
import { shortStamp } from "../record-format";
import { performRowAction } from "../row-action";
import { useAction } from "../use-action";
import { useData } from "../use-data";
import { Graph, Timeline } from "./chosen";
import { Grid } from "./grid";
import { Panel, Pill, useStamp } from "./parts";
import { TaskPanel } from "./task-panel";

/** The chosen run of each pipeline, kept while moving between its tabs. */
const chosenRuns = new Map<string, string>();

function ActionButton({
  client,
  spec,
  record,
  iconOnly,
  onDone,
}: {
  client: ComponentProps["client"];
  spec: TableRowAction;
  record: Record<string, unknown>;
  iconOnly?: boolean;
  onDone: () => void;
}) {
  const { run, pending, failed, dialog } = useAction();
  const button = (
    <button
      type="button"
      className={iconOnly ? "dsui-record-action" : "dsui-rg-button"}
      aria-label={iconOnly ? spec.label : undefined}
      aria-busy={pending}
      data-state={failed ? "error" : undefined}
      disabled={pending}
      onClick={() =>
        run({
          id: `action:${spec.label}:${JSON.stringify(record)}`,
          label: spec.label,
          confirmation: spec.confirmation,
          values: record,
          destructive: spec.variant === "danger",
          perform: () => performRowAction(client, spec, record, onDone),
        })
      }
    >
      <WorkbenchIcon name={spec.icon ?? "retry"} size={15} />
      {iconOnly ? null : spec.label}
    </button>
  );
  return (
    <>
      {iconOnly ? <Tooltip label={spec.label}>{button}</Tooltip> : button}
      {dialog}
    </>
  );
}

function DataPanel({
  client,
  source,
}: {
  client: ComponentProps["client"];
  source: DataSource;
}) {
  const { data, error } = useData<RunGridLinks>(client, source);
  const settings = useDisplayPreferences();
  return (
    <Panel title="Data">
      {error && !data ? <p role="alert">{error}</p> : null}
      {!(data || error) ? <p className="dsui-rg-muted">Loading…</p> : null}
      {data?.groups.map((group) => (
        <div key={group.label}>
          <p className="dsui-rg-group-label">{group.label}</p>
          {group.items.map((item) => (
            <button
              type="button"
              key={item.path}
              className="dsui-rg-ref"
              onClick={() => client.navigate(item.path)}
            >
              <WorkbenchIcon name="database" size={16} />
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.detail}
                  {item.at ? ` ${shortStamp(item.at, settings)}` : ""}
                </small>
              </span>
            </button>
          ))}
          {group.items.length ? null : (
            <p className="dsui-rg-muted">{group.empty}</p>
          )}
        </div>
      ))}
    </Panel>
  );
}

export default function RunGrid({ client, node }: ComponentProps) {
  const props = componentProps<RunGridProps>(node);
  const { data, error, reload } = useData<RunGridData>(client, props?.source);
  const stamp = useStamp();
  const memory = JSON.stringify(props?.source.input ?? {});
  const [chosen, setChosen] = useState(
    () => props?.run ?? chosenRuns.get(memory),
  );
  const [picked, setPicked] = useState<{ runId: string; taskId: string }>();
  if (!props) return null;
  if (error && !data) return <p role="alert">{error}</p>;
  if (!data) return <p aria-busy="true">Loading runs…</p>;
  // A run that has left the grid gives way to the newest.
  const run =
    data.runs.find((item) => item.dagRunId === chosen) ?? data.runs.at(-1);
  if (!run)
    return (
      <div className="dsui-rg dsui-rg-app">
        <p className="dsui-rg-muted">This DAG has not run yet.</p>
      </div>
    );
  const choose = (next: RunGridRun) => {
    chosenRuns.set(memory, next.dagRunId);
    setChosen(next.dagRunId);
  };
  const open = (taskId: string, of: RunGridRun = run) =>
    setPicked({ runId: of.dagRunId, taskId });
  const pickedRun = data.runs.find((item) => item.dagRunId === picked?.runId);
  const record = { ...data.record, dagRunId: run.dagRunId, state: run.state };
  const active = run.state === "running" || run.state === "queued";
  const actions = props.actions ?? {};
  const cell = picked ? pickedRun?.tasks[picked.taskId] : undefined;
  return (
    <div className="dsui-rg dsui-rg-app">
      {props.view === "graph" ? (
        <Panel title={`Graph of the run of ${stamp(run.startedAt)}`}>
          <Graph data={data} run={run} onTask={open} />
        </Panel>
      ) : (
        <>
          <Panel
            title="Run history"
            aside={
              <small className="dsui-rg-muted">
                {data.runs.length} runs · click a bar for the run, a square for
                the task
              </small>
            }
          >
            <Grid
              data={data}
              selected={run}
              onRun={choose}
              onTask={(next, taskId) => {
                choose(next);
                open(taskId, next);
              }}
            />
          </Panel>
          <div className="dsui-rg-split" data-single={!props.links}>
            <Panel
              title={
                <>
                  Run of {stamp(run.startedAt)}{" "}
                  <Pill state={run.state} label={run.label} />
                </>
              }
              aside={
                <span className="dsui-rg-row-actions">
                  {active && actions.terminateRun ? (
                    <ActionButton
                      client={client}
                      spec={actions.terminateRun}
                      record={record}
                      onDone={reload}
                      iconOnly
                    />
                  ) : null}
                  {actions.clearRun ? (
                    <ActionButton
                      client={client}
                      spec={actions.clearRun}
                      record={record}
                      onDone={reload}
                      iconOnly
                    />
                  ) : null}
                </span>
              }
            >
              <Timeline data={data} run={run} onTask={open} />
            </Panel>
            {props.links ? (
              <DataPanel client={client} source={props.links} />
            ) : null}
          </div>
        </>
      )}
      {picked && pickedRun ? (
        <TaskPanel
          client={client}
          data={data}
          run={pickedRun}
          taskId={picked.taskId}
          logResourceId={props.logResourceId}
          action={
            actions.clearTask && cell ? (
              <ActionButton
                client={client}
                spec={actions.clearTask}
                record={{
                  ...data.record,
                  dagRunId: pickedRun.dagRunId,
                  taskId: picked.taskId,
                  mapIndex: cell.mapIndex,
                  state: cell.state,
                  name: picked.taskId,
                }}
                onDone={reload}
              />
            ) : null
          }
          onClose={() => setPicked(undefined)}
        />
      ) : null}
    </div>
  );
}
