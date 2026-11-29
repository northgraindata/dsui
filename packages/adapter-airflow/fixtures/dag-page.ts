/* An invented DAG for the gallery, shaped like the DAG page's resources. */
import type { Shape } from "../../ui-fixtures/src";
import type { DagGrid, GridRun } from "../src/resources/dag-grid";
import { stateName, TASK_STATES } from "../src/states";

const TASKS: [id: string, operator: string, upstream: string[]][] = [
  ["extract_orders", "Task", []],
  ["extract_payments", "Task", []],
  [
    "load_staging",
    "SQLExecuteQueryOperator",
    ["extract_orders", "extract_payments"],
  ],
  ["dbt_run_marts", "DbtRunOperator", ["load_staging"]],
  ["dbt_test", "DbtTestOperator", ["dbt_run_marts"]],
  ["publish_dashboard", "HttpOperator", ["dbt_test"]],
];
const LONG =
  "_with_an_unusually_long_identifier_that_never_offers_a_natural_wrapping_point";
const SHARES = [0.15, 0.22, 0.11, 0.44, 0.11, 0.06];

function run(index: number, count: number): GridRun {
  const latest = index === count - 1;
  const state = latest ? "failed" : index % 13 === 4 ? "failed" : "success";
  const start = Date.UTC(2026, 0, 15 - (count - 1 - index), 5, 9, index % 9);
  const total = 780_000 * (0.85 + ((index * 37) % 41) / 130);
  const lengths = SHARES.map((share) => Math.round(total * share));
  const [orders = 0, payments = 0, staging = 0, marts = 0, tests = 0] = lengths;
  const loaded = Math.max(orders, payments);
  const starts = [
    0,
    0,
    loaded,
    loaded + staging,
    loaded + staging + marts,
    loaded + staging + marts + tests,
  ];
  const at = (ms: number) => new Date(start + ms).toISOString();
  const tasks = Object.fromEntries(
    TASKS.map(([id], task) => {
      const failed = state === "failed" && task === 4;
      const blocked = state === "failed" && task > 4;
      const taskState = failed
        ? "failed"
        : blocked
          ? "upstream_failed"
          : "success";
      const ran = !blocked;
      return [
        id,
        {
          state: taskState,
          label: stateName(taskState),
          tone: failed || blocked ? "unavailable" : "healthy",
          startedAt: ran ? at(starts[task] ?? 0) : "",
          endedAt: ran ? at((starts[task] ?? 0) + (lengths[task] ?? 0)) : "",
          durationMs: ran ? (lengths[task] ?? 0) : null,
          mapIndex: -1,
          mapped: 0,
          tryNumber: ran ? (failed ? 3 : 1) : 0,
          maxTries: 2,
          pool: "dbt",
        },
      ];
    }),
  );
  return {
    dagRunId: `scheduled__${index}`,
    state,
    label: stateName(state),
    tone: state === "failed" ? "unavailable" : "healthy",
    startedAt: at(0),
    durationMs: Math.round(total),
    tasks,
  };
}

export function dagGridFixture({ rows, longText }: Shape): DagGrid {
  const count = rows ? 52 : 0;
  const name = (id: string) => `${id}${longText ? LONG : ""}`;
  return {
    record: { dagId: "daily_revenue" },
    states: TASK_STATES.map((state) => ({ state, label: stateName(state) })),
    tasks: TASKS.map(([id, operator, upstream]) => ({
      taskId: id,
      name: name(id),
      operator,
      upstream,
    })),
    runs: Array.from({ length: count }, (_, index) => run(index, count)),
  };
}

export const dagAssetsFixture = ({ rows }: Shape) => ({
  groups: [
    {
      label: "Waits for",
      empty: "Nothing declared.",
      items: rows
        ? [
            {
              name: "raw_orders",
              detail: "last event",
              at: "2026-01-15T13:44:00Z",
              path: "/assets/1",
            },
          ]
        : [],
    },
    {
      label: "Writes",
      empty: "Nothing declared.",
      items: rows
        ? [
            {
              name: "fct_revenue",
              detail: "last event",
              at: "2026-01-14T05:21:00Z",
              path: "/assets/2",
            },
          ]
        : [],
    },
  ],
});

const SOURCE = `"""Rebuilds the daily revenue model."""

from datetime import datetime, timedelta

from airflow.sdk import DAG, task

with DAG("daily_revenue", schedule="@daily", start_date=datetime(2026, 1, 1)) as dag:

    @task
    def extract_orders() -> int:
        return 42
`;

export const dagCodeFixture = ({ rows }: Shape) =>
  rows
    ? [
        {
          content: SOURCE,
          path: "analytics/daily_revenue.py",
          facts: [
            {
              kind: "text",
              label: "Last parsed",
              at: "2026-01-15T13:59:00Z",
            },
            { kind: "state", label: "No import errors", tone: "healthy" },
          ],
        },
      ]
    : [];

export const taskLogFixture = ({ rows }: Shape) =>
  rows
    ? [
        {
          timestamp: "2026-01-15T05:09:12Z",
          event: "INFO  Running with dbt=1.9.2",
        },
        {
          timestamp: "2026-01-15T05:09:40Z",
          event: "ERROR FAIL 37 unique_fct_revenue_order_id",
        },
        {
          timestamp: "2026-01-15T05:09:41Z",
          event: "INFO  Task exited with return code 1",
        },
      ]
    : [];
