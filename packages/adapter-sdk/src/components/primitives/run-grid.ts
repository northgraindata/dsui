import type { DataSource } from "../../resource";
import { defineComponent } from "../define";
import type { TableRowAction } from "./table";

/** One task of one run, or the worst of its mapped instances. */
export interface RunGridCell {
  state: string;
  label: string;
  startedAt: string;
  endedAt: string;
  durationMs: number | null;
  mapIndex: number;
  /** How many mapped instances this stands for; zero when not mapped. */
  mapped: number;
  tryNumber: number;
  maxTries: number;
  pool: string;
}

export interface RunGridRun {
  dagRunId: string;
  state: string;
  label: string;
  startedAt: string;
  durationMs: number | null;
  /** By task ID; a task without an instance in this run is left out. */
  tasks: Record<string, RunGridCell>;
}

export interface RunGridTask {
  taskId: string;
  name: string;
  operator: string;
  upstream: readonly string[];
}

export interface RunGridData {
  /** Merged into what each action receives, such as the DAG's ID. */
  record: Record<string, string>;
  /** Every task state in the tool's own order, for the legend. */
  states: readonly { state: string; label: string }[];
  /** In the order they can run. */
  tasks: readonly RunGridTask[];
  /** Oldest first. */
  runs: readonly RunGridRun[];
}

/** What the Data panel beside a run lists, such as the assets it writes. */
export interface RunGridLinks {
  groups: readonly {
    label: string;
    empty: string;
    items: readonly {
      name: string;
      detail: string;
      /** A time shown after the detail, in the reader's own settings. */
      at?: string;
      path: string;
    }[];
  }[];
}

export interface RunGridProps {
  /** Returns `RunGridData`. */
  source: DataSource;
  /** `history` is the grid with the chosen run; `graph` draws that run. */
  view?: "history" | "graph";
  /** The run chosen at first; the newest when omitted or not shown. */
  run?: string;
  /** Returns `RunGridLinks`. */
  links?: DataSource;
  /**
   * The ID of a resource that returns `{ timestamp, event }[]` for the record,
   * `dagRunId`, `taskId`, `mapIndex` and `tryNumber`.
   */
  logResourceId?: string;
  actions?: {
    terminateRun?: TableRowAction;
    clearRun?: TableRowAction;
    clearTask?: TableRowAction;
  };
}

/**
 * A pipeline's runs against its tasks, with the chosen run's timeline or graph
 * and each task's log.
 */
export const RunGrid = defineComponent<RunGridProps>({
  id: "run-grid",
  path: "./ui/run-grid",
});
