/*
 * Invented tasks, dynamic tables, pipes and file loads, shaped like `SHOW
 * TASKS` (`predecessors`, `state`), `TASK_HISTORY`,
 * `DYNAMIC_TABLE_REFRESH_HISTORY`, `SYSTEM$PIPE_STATUS` (`executionState`,
 * `pendingFileCount`) and `COPY_HISTORY`.
 */
import type { FileEntry } from "../shared/file-picker";
import { seeded } from "../shared/format";
import { createSelector } from "../shared/graph/select";
import { ago } from "../shared/time";
import { broken } from "./access";

export type RunState = "SUCCEEDED" | "FAILED" | "SKIPPED" | "EXECUTING";

export interface Task {
  key: string;
  name: string;
  schema: string;
  /** The root task's name; every task of one graph shares it. */
  graph: string;
  /** `predecessors`: the tasks it runs after. */
  deps: string[];
  schedule?: string;
  warehouse: string;
  state: "started" | "suspended";
  suspendedByFailures: boolean;
  result: RunState;
  last: Date;
  error?: string;
  /** Oldest first. */
  history: RunState[];
  definition: string;
}

const history = (failures: number, last: RunState): RunState[] =>
  Array.from({ length: 12 }, (_, at) =>
    at >= 12 - failures ? last : "SUCCEEDED",
  );

function task(
  key: string,
  graph: string,
  deps: string[],
  minutes: number,
  extra: Partial<Task> = {},
): Task {
  const parts = key.split(".");
  const name = parts.at(-1) as string;
  const result = extra.result ?? "SUCCEEDED";
  return {
    key,
    name,
    schema: parts.slice(0, -1).join("."),
    graph,
    deps,
    warehouse: "TRANSFORM_WH",
    state: "started",
    suspendedByFailures: false,
    result,
    last: ago(minutes),
    history: history(result === "SUCCEEDED" ? 0 : 3, result),
    definition: `CREATE OR REPLACE TASK ${key}\n  WAREHOUSE = ${extra.warehouse ?? "TRANSFORM_WH"}\n${deps.length ? `  AFTER ${deps.join(", ")}` : `  SCHEDULE = '${extra.schedule ?? "60 MINUTE"}'`}\nAS\n  CALL ANALYTICS.MARTS.${name}_PROC();`,
    ...extra,
  };
}

const M = "ANALYTICS.MARTS";
const revenue = "LOAD_ORDERS_TASK";

export const tasks: Task[] = [
  task(`${M}.LOAD_ORDERS_TASK`, revenue, [], 184, {
    schedule: "60 MINUTE",
    ...(broken ? { state: "suspended", suspendedByFailures: true } : {}),
  }),
  task(`${M}.DEDUPE_ORDERS_TASK`, revenue, [`${M}.LOAD_ORDERS_TASK`], 183),
  task(
    `${M}.REFRESH_REVENUE_TASK`,
    revenue,
    [`${M}.DEDUPE_ORDERS_TASK`],
    182,
    broken
      ? { result: "FAILED", error: "Numeric value 'n/a' is not recognized" }
      : {},
  ),
  task(
    `${M}.PUBLISH_REPORTS_TASK`,
    revenue,
    [`${M}.REFRESH_REVENUE_TASK`],
    182,
    broken ? { result: "SKIPPED" } : {},
  ),
  task(
    `${M}.EXPORT_FINANCE_TASK`,
    revenue,
    [`${M}.REFRESH_REVENUE_TASK`],
    182,
    broken ? { result: "SKIPPED" } : {},
  ),
  task(`${M}.NOTIFY_BI_TASK`, revenue, [`${M}.DEDUPE_ORDERS_TASK`], 182),
  task(`${M}.BUILD_CUSTOMER_FEATURES`, "BUILD_CUSTOMER_FEATURES", [], 540, {
    schedule: "USING CRON 0 5 * * * UTC",
    warehouse: "DATA_SCIENCE_WH",
  }),
  task(
    `${M}.SCORE_CHURN`,
    "BUILD_CUSTOMER_FEATURES",
    [`${M}.BUILD_CUSTOMER_FEATURES`],
    531,
    { warehouse: "DATA_SCIENCE_WH" },
  ),
  task("RAW.SEGMENT.PRUNE_EVENTS", "PRUNE_EVENTS", [], 720, {
    schedule: "USING CRON 0 2 * * * UTC",
    warehouse: "INGEST_WH",
  }),
  task("ANALYTICS.FINANCE.CLOSE_DAY", "CLOSE_DAY", [], 810, {
    schedule: "USING CRON 30 0 * * * UTC",
  }),
];

export const taskByKey = new Map(tasks.map((item) => [item.key, item]));
export const graphOf = (root: string) =>
  tasks.filter((item) => item.graph === root);
export const taskSelector = createSelector(
  tasks.map((item) => ({
    key: item.key,
    name: item.name.toLowerCase(),
    deps: item.deps,
  })),
  {},
);

export interface DynamicTable {
  key: string;
  state: "SUCCEEDED" | "FAILED" | "UPSTREAM_FAILED";
  targetLag: string;
  warehouse: string;
  last: Date;
  error?: string;
  history: boolean[];
}

function dynamic(
  key: string,
  targetLag: string,
  minutes: number,
  state: DynamicTable["state"] = "SUCCEEDED",
  error?: string,
): DynamicTable {
  return {
    key,
    state,
    targetLag,
    warehouse: "TRANSFORM_WH",
    last: ago(minutes),
    error,
    history: Array.from({ length: 12 }, (_, at) => !(error && at > 9)),
  };
}

export const dynamicTables: DynamicTable[] = [
  dynamic(
    "ANALYTICS.STAGING.DT_ORDERS_ENRICHED",
    "5 minutes",
    6,
    broken ? "FAILED" : "SUCCEEDED",
    broken ? "SQL compilation error: invalid identifier 'CHANNEL'" : undefined,
  ),
  dynamic(
    `${M}.DT_REVENUE_DAILY`,
    "10 minutes",
    11,
    broken ? "UPSTREAM_FAILED" : "SUCCEEDED",
    broken ? "An upstream dynamic table failed to refresh." : undefined,
  ),
  dynamic(`${M}.DT_CUSTOMER_LTV`, "1 hour", 31),
];

export interface Pipe {
  key: string;
  table: string;
  /** `executionState`; the `STALLED_*` states mean nothing is loading. */
  state: string;
  pending: number;
  stage: string;
}

export const pipes: Pipe[] = [
  {
    key: "RAW.SHOPIFY.ORDERS_PIPE",
    table: "RAW.SHOPIFY.ORDERS",
    state: broken ? "STALLED_EXECUTION_ERROR" : "RUNNING",
    pending: broken ? 418 : 2,
    stage: "RAW.SHOPIFY.LANDING",
  },
  {
    key: "RAW.STRIPE.CHARGES_PIPE",
    table: "RAW.STRIPE.CHARGES",
    state: "RUNNING",
    pending: 0,
    stage: "RAW.STRIPE.LANDING",
  },
  {
    key: "RAW.SEGMENT.EVENTS_PIPE",
    table: "RAW.SEGMENT.EVENTS",
    state: "RUNNING",
    pending: 14,
    stage: "RAW.SEGMENT.LANDING",
  },
  {
    key: "RAW.ZENDESK.TICKETS_PIPE",
    table: "RAW.ZENDESK.ORDERS",
    state: "PAUSED",
    pending: 0,
    stage: "RAW.ZENDESK.LANDING",
  },
];

export interface Load {
  id: string;
  file: string;
  table: string;
  pipe?: string;
  status: "Loaded" | "Load failed" | "Partially loaded";
  at: Date;
  rows: number;
  errors: number;
  error?: string;
}

const parseError =
  "Error parsing JSON: incomplete object value in line 4182, column 18";

export const loads: Load[] = Array.from({ length: 140 }, (_, index): Load => {
  const next = seeded(`load:${index}`);
  const pipe = pipes[index % 3] as Pipe;
  const failed = broken && index % 3 === 0 && index < 12;
  const minutes = index * 5.2 + next() * 4 + 3;
  const at = ago(minutes);
  const stamp = `${String(at.getHours()).padStart(2, "0")}-${String(at.getMinutes()).padStart(2, "0")}`;
  return {
    id: `load-${index}`,
    file: `${pipe.table.split(".")[2]?.toLowerCase()}/2026-11-27/${stamp}.json.gz`,
    table: pipe.table,
    pipe: index % 9 === 8 ? undefined : pipe.key,
    status: failed ? "Load failed" : "Loaded",
    at,
    rows: failed ? 0 : Math.round(400 + next() * 90_000),
    errors: failed ? 1 : 0,
    error: failed ? parseError : undefined,
  };
});

export const failedLoads = loads.filter((item) => item.status !== "Loaded");

/** Files on stages, as `LIST` returns them. */
export const stageFiles: FileEntry[] = [
  ...["SHOPIFY", "STRIPE", "SEGMENT", "HUBSPOT"].flatMap((source) =>
    [
      "orders/2026-11-27/13-40.json.gz",
      "orders/2026-11-27/13-35.json.gz",
      "customers/2026-11-27/full.csv.gz",
      "backfill/orders-2025.parquet",
      "README.txt",
    ].map((path) => `@RAW.${source}.LANDING/${path}`),
  ),
  "@ANALYTICS.FINANCE.UPLOADS/fx_rates.csv",
  "@ANALYTICS.FINANCE.UPLOADS/cost_centres.xlsx",
  "@ANALYTICS.FINANCE.UPLOADS/budget_2027.parquet",
].map((path, at) => {
  const next = seeded(path);
  return {
    path,
    size: Math.round(2_000 + next() ** 3 * 400_000_000),
    modified: ago(at * 55 + next() * 200),
  };
});
