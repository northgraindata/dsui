/*
 * Every status dbt reports, with the word people read and the shared tone that
 * colours it. states.test.ts compares the keys with dbt's artifact schemas
 * (schemas.getdbt.com: run-results v6, sources v3) and the dbt Cloud API
 * specification.
 */
import type { Tone } from "../dagster/states";

type Table<K extends string> = Record<K, readonly [label: string, tone: Tone]>;
const table = <K extends string>(rows: Table<K>) => rows;

/** What running a model, seed or snapshot ends in. */
export const nodeStates = table({
  success: ["Success", "success"],
  error: ["Error", "failed"],
  skipped: ["Skipped", "skipped"],
  "partial success": ["Partial success", "up_for_retry"],
  "no-op": ["No-op", "removed"],
});

/** What running a test ends in. */
export const testStates = table({
  pass: ["Pass", "success"],
  error: ["Error", "failed"],
  fail: ["Fail", "failed"],
  warn: ["Warn", "up_for_retry"],
  skipped: ["Skipped", "skipped"],
});

/** What checking a source's freshness ends in. */
export const freshnessStates = table({
  pass: ["Fresh", "success"],
  warn: ["Stale, warning", "up_for_retry"],
  error: ["Stale, error", "failed"],
  "runtime error": ["Check failed", "failed"],
});

/** A dbt Cloud run, as the adapter names its numbered statuses. */
export const runStates = table({
  queued: ["Queued", "queued"],
  starting: ["Starting", "running"],
  running: ["Running", "running"],
  success: ["Success", "success"],
  error: ["Error", "failed"],
  cancelled: ["Cancelled", "removed"],
});

export type NodeStatus = keyof typeof nodeStates;
export type TestStatus = keyof typeof testStates;
export type FreshnessStatus = keyof typeof freshnessStates;
export type RunStatus = keyof typeof runStates;
export type ResultStatus = NodeStatus | TestStatus;

export const resultState = (status: ResultStatus) =>
  status in testStates
    ? testStates[status as TestStatus]
    : nodeStates[status as NodeStatus];
