/*
 * Invented scheduled queries, data transfers and load jobs, shaped like the
 * Data Transfer Service's configs and runs and `JOBS` with `job_type = 'LOAD'`.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";
import { PROJECT } from "./data";

export interface Run {
  at: Date;
  ok: boolean;
  ms: number;
}

export interface Config {
  id: string;
  name: string;
  /** A scheduled query is a transfer whose source is a query. */
  kind: "query" | "transfer";
  source: string;
  destination: string;
  schedule: string;
  enabled: boolean;
  next: Date;
  runs: Run[];
  error?: string;
  sql?: string;
}

/** `since` is how long ago the latest run started, in minutes. */
const history = (
  id: string,
  every: number,
  since: number,
  failing: number,
): Run[] =>
  Array.from({ length: 20 }, (_, at) => {
    const next = seeded(`${id}:${at}`);
    return {
      at: ago(at * every + since),
      ok: !(broken && at < failing),
      ms: Math.round(8_000 + next() * 90_000),
    };
  });

const config = (
  entry: Omit<Config, "runs" | "enabled" | "next"> & {
    every: number;
    since: number;
    failing?: number;
    enabled?: boolean;
  },
): Config => {
  const { every, since, failing = 0, enabled = true, error, ...rest } = entry;
  return {
    ...rest,
    enabled,
    next: ago(-(every - since)),
    runs: history(rest.id, every, since, failing),
    error: broken ? error : undefined,
  };
};

export const scheduledQueries: Config[] = [
  config({
    id: "daily-revenue",
    name: "Daily revenue",
    kind: "query",
    source: "Scheduled query",
    destination: "marts.daily_revenue",
    schedule: "Every hour",
    every: 60,
    since: 35,
    sql: "MERGE `acme-analytics.marts.daily_revenue` t\nUSING (\n  SELECT order_date AS day, SUM(total_price) AS revenue, COUNT(*) AS orders\n  FROM `acme-analytics.marts.fct_orders`\n  WHERE order_date >= DATE_SUB(@run_date, INTERVAL 3 DAY)\n  GROUP BY day\n) s\nON t.day = s.day\nWHEN MATCHED THEN UPDATE SET revenue = s.revenue, orders = s.orders\nWHEN NOT MATCHED THEN INSERT ROW",
  }),
  config({
    id: "customer-ltv",
    name: "Customer lifetime value",
    kind: "query",
    source: "Scheduled query",
    destination: "marts.customer_ltv",
    schedule: "Every day 03:00 UTC",
    every: 1440,
    since: 660,
    failing: 3,
    error:
      "Not found: Table acme-analytics:marts.refunds was not found in location US",
    sql: "SELECT customer_id, SUM(total_price) - IFNULL(SUM(refunded), 0) AS ltv\nFROM `acme-analytics.marts.fct_orders`\nLEFT JOIN `acme-analytics.marts.refunds` USING (order_id)\nWHERE order_date >= '2020-01-01'\nGROUP BY customer_id",
  }),
  config({
    id: "export-finance",
    name: "Finance export",
    kind: "query",
    source: "Scheduled query",
    destination: "gs://acme-finance/exports",
    schedule: "First day of the month",
    every: 43_200,
    since: 37980,
    enabled: false,
    sql: "EXPORT DATA OPTIONS (uri = 'gs://acme-finance/exports/*.csv', format = 'CSV') AS\nSELECT * FROM `acme-analytics.marts.daily_revenue`",
  }),
];

export const transfers: Config[] = [
  config({
    id: "google-ads",
    name: "Google Ads",
    kind: "transfer",
    source: "Google Ads",
    destination: "marketing",
    schedule: "Every day 06:00 UTC",
    every: 1440,
    since: 480,
    failing: 2,
    error:
      "UNAUTHENTICATED: The refresh token has expired. Sign in to Google Ads again.",
  }),
  config({
    id: "ga4",
    name: "Google Analytics 4",
    kind: "transfer",
    source: "Google Analytics 4",
    destination: "analytics",
    schedule: "Every day 07:00 UTC",
    every: 1440,
    since: 420,
  }),
  config({
    id: "s3-invoices",
    name: "Invoices from S3",
    kind: "transfer",
    source: "Amazon S3",
    destination: "staging.invoices",
    schedule: "Every 6 hours",
    every: 360,
    since: 120,
  }),
];

export const configs = [...scheduledQueries, ...transfers];
export const configById = new Map(configs.map((item) => [item.id, item]));

export const failing = (item: Config) =>
  item.enabled && item.runs[0]?.ok === false;

export const bucketFiles = [
  "invoices/2026-11-26.csv",
  "invoices/2026-11-27.csv",
  "events/export-000.parquet",
  "events/export-001.parquet",
  "crm/accounts.json",
].map((path, at) => ({
  path: `gs://acme-landing/${path}`.slice("gs://".length),
  size: Math.round(seeded(path)() * 4e8),
  modified: ago(120 + at * 700),
}));

export const loads = Array.from({ length: 36 }, (_, at) => {
  const next = seeded(`load-${at}`);
  const bad = broken && (at === 1 || at === 9);
  const table = ["shop.orders", "shop.customers", "files.events"][at % 3];
  return {
    id: `load_${at}`,
    at: ago(25 + at * 95),
    file: `gs://acme-landing/${["orders", "customers", "events"][at % 3]}/part-${String(at).padStart(4, "0")}.${at % 3 === 2 ? "parquet" : "csv"}`,
    table: `${at % 3 === 2 ? PROJECT : "acme-raw"}.${table}`,
    rows: bad ? 0 : Math.round(next() * 80_000),
    bytes: Math.round(next() * 2e8),
    error: bad
      ? "Error while reading data: CSV table encountered too many errors, giving up. Rows: 41; errors: 1."
      : "",
  };
});

export const issues = [
  ...configs.filter(failing).map((item) => ({
    id: item.id,
    title: item.name,
    cause: item.error ?? "The last run failed",
    where: item.kind === "query" ? "Scheduled query" : "Data transfer",
    page: "pipelines",
    path: `/pipelines/${item.id}`,
    history: item.runs.map((run) => run.ok).reverse(),
  })),
  ...(broken
    ? [
        {
          id: "mv",
          title: "marts.revenue_by_day_mv",
          cause:
            "invalidQuery: Column order_date was removed from marts.fct_orders",
          where: "Materialized view refresh",
          page: "catalog",
          path: `/catalog/${PROJECT}.marts.revenue_by_day_mv`,
          history: undefined,
        },
      ]
    : []),
];
