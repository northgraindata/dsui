import { defineFixtures, type Shape } from "../../ui-fixtures/src";

const stretch = (text: string, shape: Shape) =>
  shape.longText ? `${text}_${"x".repeat(42)}` : text;

const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const paged = (
  shape: Shape,
  items: Record<string, unknown>[],
  choices: Record<string, string[]>,
) => ({
  items: shape.rows ? items : [],
  total: shape.rows ? items.length : 0,
  choices,
});

const DBT = "dbt-runner@acme-analytics.iam.gserviceaccount.com";
const LOOKER = "looker@acme-analytics.iam.gserviceaccount.com";

const job = (
  id: string,
  sql: string,
  user: string,
  minutes: number,
  duration: string,
  billed: string,
  status: "Succeeded" | "Failed" | "Running" | "Pending" = "Succeeded",
  detail = "",
) => ({
  id,
  sql,
  user,
  startedAt: ago(minutes),
  duration,
  billed,
  status,
  statusTone: {
    Succeeded: "healthy",
    Failed: "unavailable",
    Running: "info",
    Pending: "degraded",
  }[status],
  detail,
  source: id.startsWith("scheduled")
    ? "Scheduled"
    : user === DBT
      ? "dbt"
      : user === LOOKER
        ? "Looker"
        : "Console",
  cost: billed.endsWith("GiB")
    ? `$${((Number.parseFloat(billed) / 1024) * 6.25).toFixed(2)}`
    : "",
  canCancel: status === "Running" || status === "Pending",
});

const QUERY =
  "SELECT user_pseudo_id, event_name, COUNT(*) AS events\nFROM `acme-analytics.analytics.events`\nGROUP BY user_pseudo_id, event_name\nORDER BY events DESC\nLIMIT 1000";

const jobs = [
  job(
    "bquxjob_1a2b3c",
    QUERY.replaceAll("\n", " "),
    "marta@acme.com",
    2,
    "1m 14s",
    "-",
    "Running",
  ),
  job(
    "bquxjob_4d5e6f",
    "SELECT campaign_id, SUM(cost_micros) / 1e6 AS spend FROM `acme-analytics.marketing.ads_stats` GROUP BY campaign_id",
    LOOKER,
    6,
    "4.20 s",
    "38.0 GiB",
  ),
  job(
    "dbt_7f8a9b",
    "CREATE OR REPLACE TABLE `acme-analytics.marts.fct_orders` AS SELECT o.*, c.segment FROM `acme-analytics.staging.stg_orders` o JOIN `acme-analytics.marts.dim_customers` c USING (customer_id)",
    DBT,
    18,
    "3m 2s",
    "214 GiB",
  ),
  job(
    "bquxjob_0c1d2e",
    "SELECT * FROM `acme-analytics.marts.fct_orders` WHERE order_id = 84120931",
    "jan@acme.com",
    41,
    "2.10 s",
    "Cached",
  ),
  job(
    "scheduled_query_5f6a",
    "MERGE `acme-analytics.marts.customer_ltv` t USING (SELECT customer_id, SUM(amount) AS ltv FROM `acme-analytics.marts.fct_orders` GROUP BY customer_id) s ON t.customer_id = s.customer_id",
    "scheduled@acme-analytics.iam.gserviceaccount.com",
    95,
    "12.4 s",
    "-",
    "Failed",
    "Unrecognized name: amount at [1:91]",
  ),
];

const object = (
  dataset: string,
  name: string,
  kind: string,
  rows: string,
  size: string,
  partitioned: string,
  clustered: string,
  minutes: number,
) => ({
  id: `acme-analytics.${dataset}.${name}`,
  path: `/catalog/acme-analytics.${dataset}.${name}`,
  icon:
    kind === "View" ? "eye" : kind === "External table" ? "external" : "table",
  dataset,
  name,
  kind,
  rows,
  size,
  partitioned,
  clustered,
  altered: ago(minutes),
});

const objects = [
  object(
    "analytics",
    "events",
    "Table",
    "4.8B",
    "1.8 TiB",
    "event_date",
    "event_name",
    40,
  ),
  object(
    "marts",
    "fct_orders",
    "Table",
    "18.4M",
    "214 GiB",
    "order_date",
    "customer_id",
    18,
  ),
  object("marts", "customer_ltv", "Table", "2.1M", "1.4 GiB", "-", "-", 1_900),
  object(
    "marts",
    "daily_revenue",
    "Materialized view",
    "1,460",
    "96.0 KiB",
    "-",
    "-",
    55,
  ),
  object(
    "marketing",
    "ads_stats",
    "Table",
    "92.3M",
    "38.0 GiB",
    "segments_date",
    "campaign_id",
    2_400,
  ),
  object("staging", "stg_orders", "View", "-", "-", "-", "-", 12_000),
  object("raw", "invoices_gcs", "External table", "-", "-", "-", "-", 30_000),
];

const columns = [
  ["event_date", "DATE", ""],
  ["event_timestamp", "TIMESTAMP", ""],
  ["event_name", "STRING", ""],
  ["user_pseudo_id", "STRING", ""],
  ["event_params", "RECORD", "REPEATED"],
  ["event_params.key", "STRING", ""],
  ["event_params.value", "RECORD", ""],
  ["event_params.value.string_value", "STRING", ""],
  ["event_params.value.int_value", "INTEGER", ""],
  ["device", "RECORD", ""],
  ["device.category", "STRING", ""],
].map(([name = "", type = "", badges = ""]) => ({
  name,
  type,
  badges: badges ? [badges] : [],
  comment: "",
  examples:
    {
      event_date: "2026-12-11 · 2026-12-10",
      event_name: "page_view · purchase",
      "device.category": "desktop · mobile",
    }[name] ?? (type === "RECORD" ? "{…}" : ""),
}));

const series = (
  shape: Shape,
  points: number,
  minutes: number,
  value: (at: number) => number,
) =>
  shape.rows
    ? Array.from({ length: points }, (_, at) => ({
        time: Date.now() - (points - 1 - at) * minutes * 60_000,
        value: Math.round(value(at)),
      }))
    : [];

const history = (failed: number) =>
  Array.from({ length: 14 }, (_, at) => ({
    label: at >= 14 - failed ? "Failed" : "Succeeded",
    tone: at >= 14 - failed ? "unavailable" : "healthy",
    startedAt: ago((14 - at) * 360),
    durationMs: 12_400,
  }));

const schedule = (
  id: string,
  name: string,
  kind: string,
  into: string,
  every: string,
  failed: number,
  paused = false,
) => ({
  id,
  name,
  kind,
  into,
  schedule: every,
  status: paused ? "Paused" : failed ? "Failed" : "Succeeded",
  tone: paused ? "muted" : failed ? "unavailable" : "healthy",
  detail: failed && !paused ? "Unrecognized name: amount at [1:91]" : "",
  history: history(failed),
  next: paused ? null : ago(-120),
  paused,
});

const schedules = [
  schedule(
    "ltv",
    "Customer lifetime value",
    "Scheduled query",
    "marts",
    "every 6 hours",
    2,
  ),
  schedule("ads", "Google Ads", "google ads", "marketing", "every 24 hours", 1),
  schedule(
    "revenue",
    "Daily revenue",
    "Scheduled query",
    "marts",
    "every day 06:00",
    0,
  ),
  schedule(
    "finance",
    "Finance export",
    "Scheduled query",
    "finance",
    "every monday 07:00",
    0,
    true,
  ),
];

const failing = schedules.slice(0, 2).map((entry, at) => ({
  id: entry.id,
  title: entry.name,
  streak: at ? 1 : 2,
  cause: entry.detail,
  detail: entry.into,
  at: ago(95),
  path: `/pipelines/${entry.id}`,
  log: [entry.detail],
  history: entry.history,
  record: { id: entry.id },
}));

export default defineFixtures({
  params: {
    key: "acme-analytics.analytics.events",
    jobId: "bquxjob_1a2b3c",
    id: "ltv",
  },
  actions: {
    "estimate-query": () => ({ text: "Will read 3.6 GiB", ok: true }),
  },
  resources: {
    "home-failures": (shape) => ({
      title: "Failing now",
      total: shape.failures === "none" ? 0 : 2,
      items: shape.failures === "none" ? [] : failing,
      all: { label: "See pipelines", path: "/pipelines" },
      calm: {
        title: "Nothing is failing",
        text: "Every scheduled query and transfer succeeded on its last run.",
        action: { label: "See pipelines", path: "/pipelines" },
      },
    }),
    "stale-tables": (shape) => ({
      empty: "Every table changed as often as it usually does",
      items:
        shape.rows && shape.failures !== "none"
          ? [
              ["marts", "customer_ltv", "every 6 h", 1_900],
              ["marketing", "ads_stats", "every 12 h", 2_400],
              ["analytics", "sessions", "every 1 h", 380],
            ].map(([dataset, name, usually, minutes]) => ({
              key: `${dataset}.${name}`,
              title: name,
              atLabel: "Changed",
              at: ago(Number(minutes)),
              detail: `${dataset} · usually ${usually}`,
              path: `/catalog/acme-analytics.${dataset}.${name}?tab=Freshness`,
            }))
          : [],
    }),
    "home-hours": (shape) => ({
      hours: Array.from({ length: 24 }, (_, at) => ({
        at: new Date(
          Math.floor(Date.now() / 3_600_000 - 23 + at) * 3_600_000,
        ).toISOString(),
        succeeded: shape.rows
          ? Math.round(420 + Math.sin(at / 3) * 260 + (at % 4) * 35)
          : 0,
        failed:
          shape.rows && shape.failures !== "none" && at % 7 === 5 ? 38 : 0,
      })),
    }),
    "home-tiles": (shape) => [
      {
        tiles: [
          { label: "Running queries", value: 3, detail: "1 pending" },
          {
            label: "Failed, 24 hours",
            value: shape.failures === "none" ? "0" : "114",
            detail: "of 11.2K queries",
            ...(shape.failures === "none" ? {} : { tone: "unavailable" }),
          },
          {
            label: "Processed, 24 hours",
            value: "9.8 TiB",
            detail: "7.1 TiB billed",
          },
          {
            label: "Slot time, 24 hours",
            value: "412h 6m",
            detail: "17 slots on average",
          },
        ],
      },
    ],
    "home-slowest": (shape) => ({
      empty: "No query ran in the last 24 hours",
      items: shape.rows
        ? [
            [
              "dbt_7f8a9b",
              jobs[2]?.sql,
              "Stage 1: waited for slots",
              "3m 2s",
              1,
            ],
            ["bquxjob_1a2b3c", jobs[0]?.sql, "marta@acme.com", "1m 14s", 0.41],
            ["scheduled_query_5f6a", jobs[4]?.sql, "scheduled", "12.4 s", 0.07],
            ["bquxjob_4d5e6f", jobs[1]?.sql, "looker", "4.20 s", 0.02],
          ].map(([key, title, detail, text, share]) => ({
            key,
            title,
            mono: true,
            detail,
            figure: { text, share },
            path: `/queries/${key}`,
          }))
        : [],
    }),
    "home-running": (shape) => ({
      count: shape.rows ? 4 : 0,
      empty: "No query is running",
      items: shape.rows
        ? [
            ["bquxjob_1a2b3c", jobs[0]?.sql, "Running · marta", 2],
            ["dbt_7f8a9b", jobs[2]?.sql, "Running · dbt-runner", 1],
            ["bquxjob_4d5e6f", jobs[1]?.sql, "Running · looker", 1],
            ["bquxjob_0c1d2e", jobs[3]?.sql, "Pending · jan", 0],
          ].map(([key, title, detail, minutes]) => ({
            key,
            title,
            mono: true,
            detail,
            since: ago(Number(minutes)),
            path: `/queries/${key}`,
          }))
        : [],
    }),
    schedules: (shape) => (shape.rows ? schedules : []),
    schedule: () => [
      {
        ...schedules[0],
        query:
          "SELECT customer_id, SUM(total_price) AS ltv\nFROM `acme-analytics.marts.fct_orders`\nGROUP BY customer_id",
        facts: [
          { kind: "state", label: "Failed", tone: "unavailable" },
          { kind: "text", label: "every 6 hours" },
          { kind: "text", label: "Scheduled query" },
        ],
      },
    ],
    "schedule-runs": (shape) =>
      shape.rows
        ? Array.from({ length: 12 }, (_, at) => ({
            status: at < 2 ? "Failed" : "Succeeded",
            tone: at < 2 ? "unavailable" : "healthy",
            at: ago(95 + at * 360),
            duration: at < 2 ? "4.10 s" : "12.4 s",
            error: at < 2 ? "Unrecognized name: amount at [1:91]" : "",
          }))
        : [],
    "load-jobs": (shape) =>
      shape.rows
        ? [
            {
              at: ago(30),
              source: "gs://acme-landing/invoices/2026-12-11/*.parquet",
              into: "raw.invoices",
              read: "1.2 GiB",
              status: "Succeeded",
              tone: "healthy",
              detail: "",
            },
            {
              at: ago(300),
              source: "gs://acme-landing/refunds/refunds.csv",
              into: "raw.refunds",
              read: "4.0 MiB",
              status: "Failed",
              tone: "unavailable",
              detail:
                "CSV table references column position 7, but line contains only 6 columns.",
            },
          ]
        : [],
    "query-groups": (shape) =>
      shape.rows
        ? jobs.map((entry, at) => ({
            id: entry.id,
            sql: entry.sql,
            runs: String([6, 96, 24, 1, 4][at]),
            average: entry.duration,
            slot: ["41m 8s", "6m 2s", "1h 4m", "1.20 s", "48.0 s"][at],
            billed: entry.billed,
            cost: entry.cost,
          }))
        : [],
    "slot-load": (shape) =>
      series(shape, 48, 30, (at) => 120 + Math.sin(at / 4) * 80),
    "query-runs": (shape) =>
      series(shape, 24, 60, (at) => (at === 23 ? 182 : 40 + (at % 5) * 3)),
    "query-tiles": () => [
      {
        tiles: [
          { label: "Duration", value: "3m 2s" },
          { label: "Cost on demand", value: "$1.31" },
          { label: "Processed", value: "214 GiB" },
          { label: "Slot time", value: "1h 4m" },
          { label: "Rows", value: "18.4M" },
        ],
      },
    ],
    "cost-tiles": () => [
      {
        tiles: [
          { label: "Queries, 30 days", value: "$1,842.10" },
          { label: "Billed", value: "295 TiB" },
          { label: "Slot time", value: "612h 4m" },
          { label: "Runs", value: "48.2K" },
        ],
      },
    ],
    "cost-by-day": (shape) =>
      series(
        shape,
        30,
        1_440,
        (at) => 60 + (at % 7 < 5 ? 20 : -35) + (at % 3) * 4,
      ),
    "cost-by-user": (shape) =>
      shape.rows
        ? [
            { user: DBT, runs: "21.4K", billed: "142 TiB", cost: "$887.50" },
            {
              user: LOOKER,
              runs: "24.1K",
              billed: "98.0 TiB",
              cost: "$612.50",
            },
            {
              user: "marta@acme.com",
              runs: "412",
              billed: "41.2 TiB",
              cost: "$257.50",
            },
          ]
        : [],
    "storage-by-dataset": (shape) =>
      shape.rows
        ? [
            {
              dataset: "analytics",
              logical: "2.1 TiB",
              physical: "340 GiB",
              cost: "$43.01",
            },
            {
              dataset: "marts",
              logical: "216 GiB",
              physical: "48.0 GiB",
              cost: "$4.32",
            },
          ]
        : [],
    settings: () => ({
      project: "acme-analytics",
      location: "US",
      signedInWith: "Service account key",
      maximumBytesBilled: "1.0 TiB",
      readOnly: "No",
    }),
    "table-history": (shape) =>
      shape.rows
        ? Array.from({ length: 10 }, (_, at) => ({
            at: ago(40 + at * 720),
            change: at % 4 === 3 ? "MERGE" : "INSERT",
            by: DBT,
            added: ["48.2M", "51.0M", "47.9M", "1.2M"][at % 4],
            removed: at % 4 === 3 ? "1,204" : "-",
            open: "/sql",
          }))
        : [],
    "table-freshness": (shape) =>
      series(shape, 7, 1_440, (at) => 90_000_000 + (at % 3) * 8_000_000),
    "table-lineage": () => ({
      subject: { name: "events", detail: "analytics" },
      upstream: {
        empty: "Nothing wrote it in the last 7 days",
        items: [
          {
            name: "events_intraday",
            detail: "analytics",
            path: "/catalog/acme-analytics.analytics.events_intraday",
          },
        ],
      },
      downstream: {
        empty: "Nothing read it into a table in the last 7 days",
        items: [
          {
            name: "sessions",
            detail: "analytics",
            path: "/catalog/acme-analytics.analytics.sessions",
          },
          {
            name: "fct_orders",
            detail: "marts",
            path: "/catalog/acme-analytics.marts.fct_orders",
          },
        ],
      },
    }),
    "table-partitions": (shape) =>
      shape.rows
        ? Array.from({ length: 14 }, (_, at) => ({
            partition: String(20261211 - at),
            rows: "48.2M",
            size: "19.4 GiB",
            modified: ago(40 + at * 1_440),
          }))
        : [],
    "routine-details": () => [
      {
        details: {
          type: "SCALAR FUNCTION",
          language: "SQL",
          lastAltered: ago(1_440),
        },
        definitions: [{ text: "(total - cost) / NULLIF(total, 0)" }],
      },
    ],
    "queries-page": (shape) =>
      paged(
        shape,
        jobs.map((entry) => ({ ...entry, sql: stretch(entry.sql, shape) })),
        {
          user: [DBT, LOOKER, "jan@acme.com", "marta@acme.com"],
          source: ["Console", "Looker", "Scheduled", "dbt"],
        },
      ),
    "query-detail": () => ({
      status: "Succeeded",
      started: ago(18),
      user: DBT,
      duration: "3m 2s",
      processed: "214 GiB",
      billed: "214 GiB",
      slotTime: "1h 4m",
      error: "-",
      slow: "Stage 1: waited for slots",
    }),
    "query-text": () => [{ text: QUERY }],
    "query-stages": (shape) =>
      shape.rows
        ? [
            {
              name: "S00: Input",
              read: "4.8B",
              written: "90.1M",
              slotTime: "41m 8s",
              spilled: "-",
            },
            {
              name: "S01: Aggregate",
              read: "90.1M",
              written: "1,000",
              slotTime: "21m 40s",
              spilled: "12.4 GiB",
            },
            {
              name: "S02: Output",
              read: "1,000",
              written: "1,000",
              slotTime: "1.20 s",
              spilled: "-",
            },
          ]
        : [],
    "catalog-page": (shape) =>
      paged(
        shape,
        objects.map((entry) => ({
          ...entry,
          name: stretch(entry.name, shape),
        })),
        { dataset: ["analytics", "marketing", "marts", "raw", "staging"] },
      ),
    columns: (shape) => (shape.rows ? columns : []),
    "preview-rows": (shape) =>
      shape.rows
        ? Array.from({ length: 12 }, (_, at) => ({
            event_date: "2026-12-11",
            event_timestamp: ago(at * 3),
            event_name: ["page_view", "scroll", "purchase"][at % 3],
            user_pseudo_id: `${1_204_000_113 + at * 977}.${1_733_900_000 + at}`,
            event_params: [
              { key: "page_location", value: { string_value: "/pricing" } },
            ],
            device: { category: at % 4 ? "desktop" : "mobile" },
          }))
        : [],
    "table-details": () => ({
      type: "Table",
      partitionedBy: "event_date",
      requiresPartitionFilter: "No",
      clusteredBy: "event_name",
      size: "1.8 TiB",
      expires: "Never",
      lastAltered: ago(40),
      description: "GA4 export, one row per event.",
    }),
    "table-ddl": () => [
      {
        ddl: "CREATE TABLE `acme-analytics.analytics.events` (\n  event_date DATE,\n  event_timestamp TIMESTAMP,\n  event_name STRING,\n  user_pseudo_id STRING\n)\nPARTITION BY event_date\nCLUSTER BY event_name;",
      },
    ],
    "workbench-schema": () => ({
      database: "acme-analytics",
      relations: objects.slice(0, 5).map((entry) => ({
        schema: entry.dataset,
        name: entry.name,
        kind: "table",
        qualified: `\`${entry.id}\``,
        columns: columns.map(({ name, type }) => ({ name, type })),
      })),
    }),
  },
});
