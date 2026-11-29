/*
 * One DAG's latest runs against its tasks, as Airflow's grid shows them: what
 * the run history, the timeline of a run and its graph all draw from.
 */
import { defineResource, poll } from "@northgraindata/dsui-adapter-sdk";
import type {
  AirflowContext,
  DagRun,
  DagTask,
  TaskInstance,
} from "../context.js";
import { stateName, stateTone, TASK_STATES } from "../states.js";
import { dagInput } from "./dags.js";

const MOST_RUNS = 52;
const FEWEST_RUNS = 10;
/** Instances come a hundred to a request, so this is about ten requests. */
const MOST_CELLS = 1000;

export const columnsFor = (tasks: number) =>
  Math.max(
    FEWEST_RUNS,
    Math.min(MOST_RUNS, Math.floor(MOST_CELLS / Math.max(1, tasks))),
  );

/** Which of a mapped task's instances stands for it: the worst state first. */
const SEVERITY = [
  "failed",
  "upstream_failed",
  "up_for_retry",
  "restarting",
  "running",
  "awaiting_input",
  "deferred",
  "up_for_reschedule",
  "queued",
  "scheduled",
];
const severity = (state: string) => {
  const at = SEVERITY.indexOf(state);
  return at < 0 ? SEVERITY.length : at;
};

const took = (start: string, end: string) => {
  const ms = Date.parse(end) - Date.parse(start);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
};

function cellOf(instances: readonly TaskInstance[]) {
  const [shown] = [...instances].sort(
    (a, b) => severity(a.state) - severity(b.state) || a.mapIndex - b.mapIndex,
  );
  if (!shown) return undefined;
  return {
    state: shown.state,
    label: stateName(shown.state),
    tone: stateTone(shown.state),
    startedAt: shown.startDate,
    endedAt: shown.endDate,
    durationMs:
      shown.duration === null
        ? took(shown.startDate, shown.endDate)
        : Math.round(shown.duration * 1000),
    mapIndex: shown.mapIndex,
    mapped: instances.length > 1 ? instances.length : 0,
    tryNumber: shown.tryNumber,
    maxTries: shown.maxTries,
    pool: shown.pool,
  };
}

/** Tasks in the order they can run: nothing before what it waits for. */
export function inRunOrder(tasks: readonly DagTask[]): DagTask[] {
  const left = new Map(tasks.map((task) => [task.taskId, task]));
  const placed: DagTask[] = [];
  while (left.size) {
    const ready = [...left.values()].filter((task) =>
      task.upstreamTaskIds.every((id) => !left.has(id)),
    );
    // A cycle cannot run, so whatever remains keeps Airflow's order.
    const next = ready.length ? ready : [...left.values()];
    for (const task of next.sort((a, b) => a.taskId.localeCompare(b.taskId))) {
      placed.push(task);
      left.delete(task.taskId);
    }
  }
  return placed;
}

function runOf(run: DagRun, instances: readonly TaskInstance[]) {
  const byTask = new Map<string, TaskInstance[]>();
  for (const item of instances)
    byTask.set(item.taskId, [...(byTask.get(item.taskId) ?? []), item]);
  return {
    dagRunId: run.dagRunId,
    state: run.state,
    label: stateName(run.state),
    tone: run.state === "queued" ? "queued" : stateTone(run.state),
    startedAt: run.startDate || run.runAfter || run.logicalDate,
    durationMs: took(run.startDate, run.endDate),
    tasks: Object.fromEntries(
      [...byTask].flatMap(([taskId, items]) => {
        const cell = cellOf(items);
        return cell ? [[taskId, cell]] : [];
      }),
    ),
  };
}

export type GridRun = ReturnType<typeof runOf>;

export interface GridTask {
  taskId: string;
  name: string;
  operator: string;
  upstream: string[];
}

export interface DagGrid {
  record: { dagId: string };
  /** Every task state, in Airflow's order, for the legend. */
  states: { state: string; label: string }[];
  tasks: GridTask[];
  /** Oldest first. */
  runs: GridRun[];
}

export const dagGrid = defineResource({
  id: "dag-grid",
  input: dagInput,
  query: async ({ dagId }, { client }: AirflowContext): Promise<DagGrid> => {
    const tasks = inRunOrder(await client.listDagTasks(dagId));
    const { items: runs } = await client.listDagRunPage(dagId, {
      limit: columnsFor(tasks.length),
      offset: 0,
      search: "",
    });
    const due = runs
      .map((run) => run.runAfter || run.logicalDate || run.startDate)
      .filter(Boolean)
      .sort();
    const instances = runs.length
      ? await client.listGridInstances(dagId, {
          ids: runs.map((run) => run.dagRunId),
          since: due[0] ?? "",
        })
      : [];
    return {
      record: { dagId },
      states: TASK_STATES.map((state) => ({ state, label: stateName(state) })),
      tasks: tasks.map((task) => ({
        taskId: task.taskId,
        name: task.name,
        operator: task.operator,
        upstream: [...task.upstreamTaskIds],
      })),
      runs: [...runs].reverse().map((run) =>
        runOf(
          run,
          instances.filter((item) => item.dagRunId === run.dagRunId),
        ),
      ),
    };
  },
  refresh: poll("10s"),
});
