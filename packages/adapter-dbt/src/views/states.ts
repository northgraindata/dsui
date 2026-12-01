/* Every status dbt reports, with the word people read and its tone. */
import type { Latest, Run, RunStatus } from "../data.js";
import type {
  Freshness,
  Resource,
  ResourceType,
  ResultStatus,
} from "../project.js";

export type Tone =
  | "healthy"
  | "warning"
  | "unavailable"
  | "info"
  | "skipped"
  | "muted";

export const RESULT_STATE: Record<ResultStatus, [string, Tone]> = {
  success: ["Success", "healthy"],
  pass: ["Pass", "healthy"],
  error: ["Error", "unavailable"],
  fail: ["Fail", "unavailable"],
  warn: ["Warn", "warning"],
  skipped: ["Skipped", "skipped"],
};

export const RUN_STATE: Record<RunStatus, [string, Tone]> = {
  queued: ["Queued", "muted"],
  starting: ["Starting", "info"],
  running: ["Running", "info"],
  success: ["Success", "healthy"],
  error: ["Error", "unavailable"],
  cancelled: ["Cancelled", "muted"],
};

export const FRESHNESS_STATE: Record<Freshness["status"], [string, Tone]> = {
  pass: ["Fresh", "healthy"],
  warn: ["Stale, warning", "warning"],
  error: ["Stale, error", "unavailable"],
  "runtime error": ["Check failed", "unavailable"],
};

export const TYPE_NAME: Record<ResourceType, string> = {
  source: "Source",
  seed: "Seed",
  model: "Model",
  snapshot: "Snapshot",
  exposure: "Exposure",
  semantic_model: "Semantic model",
  metric: "Metric",
};

export const isActive = (run: Run) =>
  run.status === "queued" ||
  run.status === "starting" ||
  run.status === "running";

/** What a resource's last run, or a source's last freshness check, says. */
export function resourceState(
  item: Resource,
  latest: ReadonlyMap<string, Latest>,
  freshness: ReadonlyMap<string, Freshness>,
): [string, Tone] {
  if (item.type === "source") {
    const check = freshness.get(item.key);
    return check
      ? FRESHNESS_STATE[check.status]
      : ["Freshness not checked", "muted"];
  }
  if (["exposure", "semantic_model", "metric"].includes(item.type))
    return ["Not run by dbt", "muted"];
  if (item.materialized === "ephemeral")
    return ["Ephemeral, never run", "muted"];
  const found = latest.get(item.key);
  return found ? RESULT_STATE[found.result.status] : ["No result yet", "muted"];
}

/** A node's results as the strip a list draws, oldest first. */
export const strip = (history: readonly Latest[]) =>
  [...history].reverse().map(({ run, result }) => ({
    label: RESULT_STATE[result.status][0],
    tone: RESULT_STATE[result.status][1],
    startedAt: run.startedAt,
    durationMs: Math.round(result.seconds * 1000),
  }));

export const plural = (count: number, one: string, more = `${one}s`) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : more}`;

export const nodePath = (key: string) =>
  `/${key.startsWith("test.") || key.startsWith("unit_test.") ? "tests" : "catalog"}/${encodeURIComponent(key)}`;
export const runPath = (id: string) => `/runs/${encodeURIComponent(id)}`;

export const duration = (seconds: number) => {
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60
    ? `${minutes}m ${Math.round(seconds % 60)}s`
    : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};
