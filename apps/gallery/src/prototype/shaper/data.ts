/*
 * A Shaper server as its API describes it, checked against Shaper 0.27.0: apps
 * with a folder path, the latest run of each task and nothing older, and no
 * error text for a scheduled run.
 */
import { ago, NOW } from "../shared/time";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

/** The gallery's switch for a state with nothing failing. */
const broken = stored("dsui-prototype-failing") !== "none";

export type Visibility = "private" | "public" | "password-protected";

export interface Dashboard {
  id: string;
  name: string;
  /** Folder path such as `/Sales/`; the root is `/`. */
  path: string;
  visibility: Visibility;
  updated: Date;
  updatedBy: string;
  created: Date;
}

export interface Task {
  id: string;
  name: string;
  path: string;
  content: string;
  updated: Date;
  updatedBy: string;
  lastRun?: { at: Date; ok: boolean; ms: number };
  nextRun?: Date;
}

export interface Folder {
  /** The folder's own path, ending in a slash. */
  path: string;
  name: string;
}

export const folders: Folder[] = [
  "/Finance/",
  "/Finance/Board/",
  "/Marketing/",
  "/Operations/",
  "/Product/",
  "/Sales/",
  "/Sales/Regions/",
  "/Customers/",
].map((path) => ({ path, name: path.split("/").at(-2) ?? "" }));

const people = ["Ada Nowak", "Marek Lis", "Priya Shah", "CI deploy key"];
const who = (at: number) => people[at % people.length] ?? "";

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const named: [path: string, names: string[]][] = [
  ["/", ["Company overview", "Today"]],
  [
    "/Sales/",
    [
      "Orders",
      "Pipeline",
      "Win rate",
      "Quota attainment",
      "Discounts",
      "Renewals",
    ],
  ],
  [
    "/Sales/Regions/",
    ["Poland", "Germany", "Czechia", "Sweden", "Nordics", "DACH"],
  ],
  [
    "/Finance/",
    [
      "Revenue",
      "MRR movements",
      "Cash position",
      "Invoices",
      "Refunds",
      "Margin by product",
    ],
  ],
  ["/Finance/Board/", ["Board pack", "Runway"]],
  [
    "/Marketing/",
    ["Campaigns", "Ad spend", "Attribution", "Newsletter", "Web traffic"],
  ],
  [
    "/Operations/",
    [
      "Fulfilment",
      "Stock levels",
      "Returns",
      "Support queue",
      "Carrier delays",
    ],
  ],
  [
    "/Product/",
    ["Activation", "Retention", "Feature use", "Trials", "Errors by release"],
  ],
  ["/Customers/", ["Acme Ltd", "Globex", "Initech", "Umbrella", "Soylent"]],
];

const shared: Record<string, Visibility> = {
  Poland: "password-protected",
  "Acme Ltd": "password-protected",
  Globex: "password-protected",
  "Company overview": "public",
  "Web traffic": "public",
};

export const dashboards: Dashboard[] = named.flatMap(([path, names], group) =>
  names.map((name, index) => {
    const seed = group * 7 + index * 3 + 1;
    return {
      id: slug(name),
      name,
      path,
      visibility: shared[name] ?? "private",
      updated: ago(seed * seed * 3 + 25),
      updatedBy: who(seed),
      created: ago(60 * 24 * (seed + 30)),
    };
  }),
);

const everyHour =
  "SELECT date_trunc('hour', now() + INTERVAL '1 hour')::TIMESTAMP::SCHEDULE;";
const everyNight =
  "SELECT (date_trunc('day', now()) + INTERVAL '1 day 2 hours')::TIMESTAMP::SCHEDULE;";
const everyMonday =
  "SELECT (date_trunc('week', now()) + INTERVAL '1 week 6 hours')::TIMESTAMP::SCHEDULE;";

type Plan = [
  name: string,
  path: string,
  schedule: string,
  body: string,
  /** Minutes since the last run; none when it has never run. */
  ranAgo: number | undefined,
  ms: number,
  /** Minutes until the next run. */
  due: number | undefined,
];

const plans: Plan[] = [
  [
    "Load orders",
    "/Sales/",
    everyHour,
    "CREATE OR REPLACE TABLE orders AS\nSELECT * FROM read_parquet('s3://acme-lake/orders/*.parquet');",
    60,
    8420,
    1,
  ],
  [
    "Refresh revenue",
    "/Finance/",
    everyHour,
    "CREATE OR REPLACE TABLE revenue_daily AS\nSELECT day, channel, sum(amount) AS amount\nFROM orders GROUP BY ALL;",
    59,
    1260,
    1,
  ],
  [
    "Sync ad spend",
    "/Marketing/",
    everyNight,
    "ATTACH 'ads' AS ads (TYPE postgres);\nCREATE OR REPLACE TABLE ad_spend AS SELECT * FROM ads.public.spend;\nSELECT count(*) AS rows FROM ad_spend;",
    718,
    22_310,
    720,
  ],
  [
    "Weekly board export",
    "/Finance/Board/",
    everyMonday,
    "COPY (SELECT * FROM revenue_daily)\nTO 's3://acme-exports/board/revenue.xlsx';",
    6240,
    4100,
    3840,
  ],
  [
    "Stock snapshot",
    "/Operations/",
    everyHour,
    "INSERT INTO stock_history\nSELECT now() AS taken_at, * FROM stock;",
    58,
    640,
    2,
  ],
  [
    "Churn alerts",
    "/Customers/",
    everyNight,
    "CREATE OR REPLACE TABLE churn_risk AS\nSELECT customer_id FROM usage_weekly WHERE events < 5;",
    719,
    3050,
    720,
  ],
  [
    "Rebuild sessions",
    "/Product/",
    everyNight,
    "CREATE OR REPLACE TABLE sessions AS\nSELECT * FROM events_sessionized;",
    720,
    95_400,
    720,
  ],
  [
    "Currency rates",
    "/Finance/",
    everyNight,
    "CREATE OR REPLACE TABLE fx_rates AS\nSELECT * FROM read_csv('https://rates.example.com/daily.csv');",
    721,
    480,
    720,
  ],
  [
    "Archive old tickets",
    "/Operations/",
    everyMonday,
    "DELETE FROM tickets WHERE closed_at < now() - INTERVAL '2 years';",
    6241,
    210,
    3840,
  ],
  [
    "Backfill 2025 invoices",
    "/Finance/",
    "",
    "INSERT INTO invoices SELECT * FROM read_parquet('s3://acme-lake/2025/*.parquet');",
    undefined,
    0,
    undefined,
  ],
  [
    "Seed regions",
    "/Sales/Regions/",
    "",
    "CREATE OR REPLACE TABLE regions AS FROM read_csv('regions.csv');",
    21_600,
    90,
    undefined,
  ],
  [
    "Newsletter segments",
    "/Marketing/",
    everyMonday,
    "CREATE OR REPLACE TABLE segments AS\nSELECT email, plan FROM customers WHERE subscribed;",
    undefined,
    0,
    3840,
  ],
];

/** Which tasks are failing, and how their latest run went. */
const failed = new Set(["Sync ad spend", "Currency rates"]);

const tables = ["orders", "invoices", "events", "customers", "tickets"];
const filler: Plan[] = tables.flatMap((table, group) =>
  ["Load", "Check", "Aggregate", "Export", "Prune", "Index"].map(
    (verb, index): Plan => [
      `${verb} ${table} ${group + index + 1}`,
      folders[(group + index) % folders.length]?.path ?? "/",
      index % 2 ? everyNight : everyHour,
      `SELECT count(*) AS rows FROM ${table};`,
      index % 2 ? 700 + group : 20 + index * 5,
      150 + (group * 7 + index) * 130,
      index % 2 ? 725 + group : 40 - index * 5,
    ],
  ),
);

export const tasks: Task[] = [...plans, ...filler].map(
  ([name, path, schedule, body, ranAgo, ms, due], index) => ({
    id: slug(name),
    name,
    path,
    content: schedule ? `${schedule}\n\n${body}` : body,
    updated: ago(900 + index * 411),
    updatedBy: who(index),
    lastRun:
      ranAgo === undefined
        ? undefined
        : { at: ago(ranAgo), ok: !(broken && failed.has(name)), ms },
    nextRun:
      due === undefined ? undefined : new Date(NOW.getTime() + due * 60_000),
  }),
);

export const failingTasks = tasks
  .filter((task) => task.lastRun && !task.lastRun.ok)
  .sort((a, b) => Number(b.lastRun?.at) - Number(a.lastRun?.at));

export const dashboardById = new Map(dashboards.map((item) => [item.id, item]));
export const taskById = new Map(tasks.map((item) => [item.id, item]));

/** The statement that sets when a task runs, as written in its SQL. */
export const scheduleOf = (content: string) =>
  content
    .split(";")
    .map((statement) => statement.trim())
    .find((statement) => /::SCHEDULE(_ALL)?\b/.test(statement));

export const statementsOf = (content: string) =>
  content
    .split(";")
    .map((statement) => statement.trim())
    .filter((statement) => statement && !/::SCHEDULE(_ALL)?\b/.test(statement));

export interface RunStatement {
  sql: string;
  ms: number;
  error?: string;
  columns: string[];
  rows: (string | number)[][];
}

const errors: Record<string, string> = {
  "Sync ad spend":
    'Binder Error: Failed to attach "ads": connection to server at "ads-db" failed: timeout expired',
  "Currency rates":
    "HTTP Error: Unable to connect to URL https://rates.example.com/daily.csv: 503 (Service Unavailable)",
};

/**
 * What Run now returns: one result for each statement, stopping at the first
 * that fails.
 */
export function runNow(task: Task, content: string) {
  const statements = statementsOf(content);
  const failsAt =
    broken && content === task.content && errors[task.name] ? 0 : -1;
  const results: RunStatement[] = [];
  for (const [index, sql] of statements.entries()) {
    const missing = /\bmissing_\w+/.exec(sql)?.[0];
    const error = missing
      ? `Catalog Error: Table with name ${missing} does not exist!`
      : index === failsAt
        ? errors[task.name]
        : undefined;
    const counts = /^SELECT count/i.test(sql);
    results.push({
      sql,
      ms: error ? 3 : 40 + sql.length * 3,
      error,
      columns: error ? [] : [counts ? "rows" : "Count"],
      rows: error ? [] : [[1200 + sql.length * 37]],
    });
    if (error) break;
  }
  return { results, total: statements.length };
}
