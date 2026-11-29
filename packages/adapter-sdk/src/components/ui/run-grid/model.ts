/* What the grid, the timeline and the graph work out from the same data. */
import type { RunGridRun, RunGridTask } from "../../primitives/run-grid";

/** A start time is printed on every this many columns, counted from the newest. */
const LABEL_EVERY = 13;
/** Columns a printed time covers; another this close would overlap it. */
const LABEL_WIDTH = 7;

/** The columns that print their time: the pointed one, the selected one, then a few. */
export function labelledColumns(
  count: number,
  selected: number,
  hovered?: number,
) {
  const first = hovered ?? selected;
  const chosen = [first];
  if (Math.abs(selected - first) >= LABEL_WIDTH) chosen.push(selected);
  for (let index = count - 1; index >= 0; index -= LABEL_EVERY)
    if (chosen.every((other) => Math.abs(other - index) >= LABEL_WIDTH))
      chosen.push(index);
  return chosen;
}

/** A step that gives at most five ticks on round times, in seconds. */
export function tickStep(seconds: number) {
  const steps = [15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21_600];
  return steps.find((step) => seconds / step <= 5) ?? 86_400;
}

/** How long something has taken; a run still going is counted until now. */
export function elapsed(
  item: { durationMs: number | null; startedAt: string; state: string },
  now = Date.now(),
) {
  if (item.durationMs !== null) return item.durationMs;
  const started = Date.parse(item.startedAt);
  return item.state === "running" && Number.isFinite(started)
    ? Math.max(0, now - started)
    : 0;
}

/** When a task began, counted from the start of its run. */
export function offset(run: RunGridRun, startedAt: string) {
  const ms = Date.parse(startedAt) - Date.parse(run.startedAt);
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

export type Glyph = "python" | "sql" | "dbt" | "http" | "bolt";

/** What an operator's name says it runs; anything else gets a neutral mark. */
export function glyphOf(operator: string): Glyph {
  const name = operator.toLowerCase();
  if (name.includes("dbt")) return "dbt";
  if (name.includes("sql")) return "sql";
  if (name.includes("http")) return "http";
  if (name.includes("python") || name === "task" || name.includes("branch"))
    return "python";
  return "bolt";
}

export const NODE = { width: 172, height: 54, column: 206, row: 96, pad: 16 };

/**
 * Places each task one column after the last thing it waits for, with the
 * tasks of a column centered against the tallest column.
 */
export function graphLayout(tasks: readonly RunGridTask[]) {
  const depth = new Map<string, number>();
  // Tasks arrive in the order they can run, so what one waits for is placed.
  for (const task of tasks)
    depth.set(
      task.taskId,
      Math.max(0, ...task.upstream.map((id) => (depth.get(id) ?? -1) + 1)),
    );
  const columns: string[][] = [];
  for (const task of tasks) {
    const at = depth.get(task.taskId) ?? 0;
    let column = columns[at];
    if (!column) {
      column = [];
      columns[at] = column;
    }
    column.push(task.taskId);
  }
  const tallest = Math.max(1, ...columns.map((column) => column.length));
  const places = new Map<string, { x: number; y: number }>();
  columns.forEach((column, x) => {
    column.forEach((id, y) => {
      places.set(id, {
        x: x * NODE.column + NODE.pad,
        y: (y + (tallest - column.length) / 2) * NODE.row + 20,
      });
    });
  });
  return {
    places,
    width: Math.max(1, columns.length) * NODE.column + NODE.pad,
    height: (tallest - 1) * NODE.row + NODE.height + 40,
  };
}
