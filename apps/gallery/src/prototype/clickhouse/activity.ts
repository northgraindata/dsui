/*
 * Invented queries, shaped like `system.processes`, `system.query_log` and
 * `system.errors`.
 */

import { seeded } from "../shared/format";
import { ago, NOW } from "../shared/time";
import { broken } from "./access";
import { tableByKey } from "./catalog";
import { mutations } from "./ops";

export const users = [
  "app_api",
  "dbt_runner",
  "grafana",
  "etl_loader",
  "ml_training",
  "kamila",
  "marek",
];

export type QueryKind = "Select" | "Insert" | "Alter";

export interface Pattern {
  /** `normalized_query_hash`. */
  hash: string;
  kind: QueryKind;
  /** As `normalizeQuery` returns it. */
  text: string;
  /** One real statement of this shape. */
  sample: string;
  tables: string[];
  user: string;
  /** In the last 24 hours. */
  runs: number;
  failed: number;
  p50: number;
  p95: number;
  readRows: number;
  readBytes: number;
  memory: number;
  marks: [selected: number, total: number];
}

type Spec = [
  kind: QueryKind,
  user: string,
  tables: string[],
  sample: string,
  figures: {
    runs: number;
    p50: number;
    p95: number;
    readRows: number;
    memory: number;
    marks: [number, number];
    failed?: number;
  },
];

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

const specs: Spec[] = [
  [
    "Select",
    "grafana",
    ["logs.application"],
    "SELECT toStartOfMinute(timestamp) AS minute, level, count()\nFROM logs.application\nWHERE service = 'checkout' AND timestamp > now() - INTERVAL 6 HOUR\nGROUP BY minute, level\nORDER BY minute",
    {
      runs: 41_208,
      p50: 84,
      p95: 310,
      readRows: 2_400_000,
      memory: 64 * MiB,
      marks: [296, 2_734_375],
    },
  ],
  [
    "Select",
    "app_api",
    ["events.events_distributed"],
    "SELECT event, count() AS total, uniq(user_id) AS users\nFROM events.events_distributed\nWHERE tenant_id = 4182 AND ts > now() - INTERVAL 30 DAY\nGROUP BY event\nORDER BY total DESC",
    {
      runs: 18_640,
      p50: 212,
      p95: 1_840,
      readRows: 38_000_000,
      memory: 380 * MiB,
      marks: [4_639, 5_102_539],
      failed: 12,
    },
  ],
  [
    "Select",
    "kamila",
    ["events.events"],
    "SELECT url, count() AS views\nFROM events.events\nWHERE properties LIKE '%campaign=black_friday%'\nGROUP BY url\nORDER BY views DESC\nLIMIT 100",
    {
      runs: 38,
      p50: 46_200,
      p95: 118_000,
      readRows: 41_800_000_000,
      memory: 11.2 * GiB,
      marks: [5_102_539, 5_102_539],
      failed: 7,
    },
  ],
  [
    "Insert",
    "etl_loader",
    ["raw.clickstream"],
    "INSERT INTO raw.clickstream (ts, user_id, event, url, properties) VALUES (now64(), 819, 'view', '/pricing', '{}')",
    {
      runs: 212_400,
      p50: 6,
      p95: 31,
      readRows: 1,
      memory: 4 * MiB,
      marks: [0, 0],
      failed: broken ? 1_934 : 0,
    },
  ],
  [
    "Insert",
    "etl_loader",
    ["events.events", "analytics.daily_active_users"],
    "INSERT INTO events.events SELECT * FROM s3('https://acme-ingest.s3.amazonaws.com/events/2026-11-27/*.parquet')",
    {
      runs: 288,
      p50: 8_400,
      p95: 19_100,
      readRows: 4_200_000,
      memory: 1.8 * GiB,
      marks: [0, 0],
    },
  ],
  [
    "Select",
    "dbt_runner",
    ["billing.invoices"],
    "SELECT account_id, toStartOfMonth(day) AS month, sum(amount)\nFROM billing.invoices FINAL\nGROUP BY account_id, month",
    {
      runs: 96,
      p50: 3_900,
      p95: 7_400,
      readRows: 18_400_000,
      memory: 2.4 * GiB,
      marks: [2_247, 2_247],
    },
  ],
  [
    "Select",
    "ml_training",
    ["events.events", "events.sessions"],
    "SELECT e.user_id, count() AS events, uniqExact(s.session_id) AS sessions\nFROM events.events AS e\nINNER JOIN events.sessions AS s USING (tenant_id, session_id)\nWHERE e.ts > now() - INTERVAL 90 DAY\nGROUP BY e.user_id",
    {
      runs: 4,
      p50: 214_000,
      p95: 388_000,
      readRows: 9_800_000_000,
      memory: 38.6 * GiB,
      marks: [1_196_289, 5_493_164],
      failed: broken ? 3 : 0,
    },
  ],
  [
    "Select",
    "grafana",
    ["logs.access"],
    "SELECT quantile(0.99)(toFloat64(attributes['duration_ms'])) AS p99\nFROM logs.access\nWHERE timestamp > now() - INTERVAL 5 MINUTE",
    {
      runs: 17_280,
      p50: 940,
      p95: 2_600,
      readRows: 61_000_000,
      memory: 210 * MiB,
      marks: [7_446, 1_354_980],
    },
  ],
  [
    "Select",
    "app_api",
    ["analytics.daily_active_users"],
    "SELECT day, uniqMerge(users) AS users\nFROM analytics.daily_active_users\nWHERE tenant_id = 4182 AND day >= today() - 90\nGROUP BY day\nORDER BY day",
    {
      runs: 9_322,
      p50: 38,
      p95: 96,
      readRows: 410_000,
      memory: 22 * MiB,
      marks: [51, 5_005],
    },
  ],
  [
    "Select",
    "marek",
    ["logs.application"],
    "SELECT *\nFROM logs.application\nWHERE trace_id = '7f3a1c9e2b844d0a'\nORDER BY timestamp",
    {
      runs: 61,
      p50: 21_700,
      p95: 52_300,
      readRows: 22_400_000_000,
      memory: 890 * MiB,
      marks: [2_734_375, 2_734_375],
    },
  ],
  [
    "Select",
    "dbt_runner",
    ["marketing.campaign_touches"],
    "SELECT campaign_id, argMin(url, ts) AS first_touch, count()\nFROM marketing.campaign_touches\nGROUP BY campaign_id",
    {
      runs: 24,
      p50: 5_200,
      p95: 8_800,
      readRows: 612_000_000,
      memory: 3.1 * GiB,
      marks: [74_707, 74_707],
    },
  ],
  [
    "Alter",
    "dbt_runner",
    ["billing.usage_daily"],
    "ALTER TABLE billing.usage_daily DELETE WHERE day = '2026-11-26'",
    {
      runs: 1,
      p50: 40,
      p95: 40,
      readRows: 0,
      memory: 2 * MiB,
      marks: [0, 0],
    },
  ],
  ...(broken
    ? [
        [
          "Alter",
          "dbt_runner",
          ["billing.invoices"],
          "ALTER TABLE billing.invoices UPDATE amount = toDecimal64(amount_text, 4) WHERE day >= '2026-10-01'",
          {
            runs: 1,
            p50: 35,
            p95: 35,
            readRows: 0,
            memory: 2 * MiB,
            marks: [0, 0],
          },
        ] satisfies Spec,
      ]
    : []),
];

/** An ALTER runs at the moment the mutation it starts is created. */
const startedAt = (sql: string) =>
  mutations.find((item) => sql.endsWith(item.command))?.created;

const normalize = (sql: string) =>
  sql
    .replace(/'(?:\\.|[^'])*'/g, "?")
    .replace(/\b\d+(?:\.\d+)?\b/g, "?")
    .replace(/\s+/g, " ");

const hashOf = (text: string) => {
  const next = seeded(text);
  return Array.from({ length: 19 }, () => Math.floor(next() * 10))
    .join("")
    .replace(/^0/, "1");
};

export const patterns: Pattern[] = specs.map(
  ([kind, user, tables, sample, figures]) => {
    const rowBytes =
      (tableByKey.get(tables[0] ?? "")?.uncompressed ?? 0) /
      Math.max(1, tableByKey.get(tables[0] ?? "")?.rows ?? 1);
    return {
      hash: hashOf(sample),
      kind,
      text: normalize(sample),
      sample,
      tables,
      user,
      ...figures,
      failed: figures.failed ?? 0,
      readBytes: Math.round(figures.readRows * Math.max(40, rowBytes * 0.4)),
    };
  },
);

export const patternByHash = new Map(patterns.map((item) => [item.hash, item]));

export interface ErrorKind {
  code: number;
  name: string;
  message: string;
}

export const errors = {
  parts: {
    code: 252,
    name: "TOO_MANY_PARTS",
    message:
      "Too many parts (3000 with average size of 306.00 B) in table 'raw.clickstream'. Merges are processing significantly slower than inserts.",
  },
  memory: {
    code: 241,
    name: "MEMORY_LIMIT_EXCEEDED",
    message:
      "Memory limit (for query) exceeded: would use 40.02 GiB (attempt to allocate chunk of 4.00 MiB), maximum: 40.00 GiB.",
  },
  timeout: {
    code: 159,
    name: "TIMEOUT_EXCEEDED",
    message: "Timeout exceeded: elapsed 120.02 seconds, maximum: 120.",
  },
  table: {
    code: 60,
    name: "UNKNOWN_TABLE",
    message:
      "Unknown table expression identifier 'events.events_v1' in scope SELECT count() FROM events.events_v1.",
  },
  view: {
    code: 395,
    name: "FUNCTION_THROW_IF_VALUE_IS_NON_ZERO",
    message:
      "unknown currency XTS: while pushing to view analytics.daily_revenue_mv.",
  },
  killed: {
    code: 394,
    name: "QUERY_WAS_CANCELLED",
    message: "Query was cancelled.",
  },
} satisfies Record<string, ErrorKind>;

const failureOf = (pattern: Pattern): ErrorKind => {
  if (pattern.tables[0] === "raw.clickstream") return errors.parts;
  if (pattern.user === "ml_training") return errors.memory;
  if (pattern.user === "kamila") return errors.timeout;
  return errors.table;
};

export interface Execution {
  id: string;
  hash: string;
  user: string;
  at: Date;
  ms: number;
  readRows: number;
  readBytes: number;
  resultRows: number;
  memory: number;
  marks: [number, number];
  error?: ErrorKind;
  client: string;
}

const clients: Record<string, string> = {
  grafana: "Grafana",
  dbt_runner: "dbt-clickhouse",
  app_api: "clickhouse-go",
  etl_loader: "clickhouse-connect",
  ml_training: "clickhouse-connect",
  kamila: "DSUI",
  marek: "ClickHouse client",
};

const uuid = (text: string) => {
  const next = seeded(text);
  const hex = (length: number) =>
    Array.from({ length }, () => Math.floor(next() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
};

/** The latest part of the log: what one page of `system.query_log` returns. */
export const executions: Execution[] = patterns
  .flatMap((pattern) => {
    const shown = Math.min(60, pattern.runs);
    return Array.from({ length: shown }, (_, index): Execution => {
      const next = seeded(`${pattern.hash}:${index}`);
      const failing =
        broken && pattern.failed > 0 && (index === 0 || next() < 0.12);
      const slow = next() > 0.92;
      const scale = 0.7 + next() * 0.6;
      const error = failing ? failureOf(pattern) : undefined;
      const figures = {
        ms: Math.round((slow ? pattern.p95 : pattern.p50) * scale),
        readRows: Math.round(pattern.readRows * scale),
        readBytes: Math.round(pattern.readBytes * scale),
        memory: Math.round(pattern.memory * scale),
        ...(error?.code === errors.timeout.code ? { ms: 120_020 } : {}),
        ...(error?.code === errors.memory.code
          ? { memory: Math.round(39.9 * GiB) }
          : {}),
        // Refused before anything is read.
        ...(error?.code === errors.parts.code ||
        error?.code === errors.table.code
          ? { ms: 3, readRows: 0, readBytes: 0 }
          : {}),
      };
      return {
        id: uuid(`${pattern.hash}:${index}`),
        hash: pattern.hash,
        user: pattern.user,
        at:
          (pattern.kind === "Alter" ? startedAt(pattern.sample) : undefined) ??
          ago(
            index * Math.max(0.4, 1440 / Math.max(shown, pattern.runs / 40)) +
              next() * 3,
          ),
        ...figures,
        resultRows:
          error || pattern.kind !== "Select" ? 0 : Math.round(1 + next() * 400),
        marks: pattern.marks,
        error,
        client: clients[pattern.user] ?? "HTTP",
      };
    });
  })
  .sort((a, b) => Number(b.at) - Number(a.at));

export const executionById = new Map(executions.map((item) => [item.id, item]));

export interface Running {
  id: string;
  hash: string;
  user: string;
  /** Seconds so far. */
  elapsed: number;
  readRows: number;
  totalRows: number;
  memory: number;
  client: string;
}

const running = (
  at: number,
  elapsed: number,
  share: number,
): Running | undefined => {
  const pattern = patterns[at];
  if (!pattern) return;
  return {
    id: uuid(`running:${at}`),
    hash: pattern.hash,
    user: pattern.user,
    elapsed,
    readRows: Math.round(pattern.readRows * share),
    totalRows: pattern.readRows,
    memory: Math.round(pattern.memory * Math.max(0.3, share)),
    client: clients[pattern.user] ?? "HTTP",
  };
};

export const processes: Running[] = [
  running(6, 187, 0.46),
  running(2, 64, 0.71),
  running(4, 5.2, 0.55),
  running(9, 3.8, 0.18),
  running(1, 0.4, 0.62),
  running(0, 0.06, 0.9),
].filter((item) => item !== undefined);

/** One bar for each hour of the last day, from `system.query_log`. */
export const hours = Array.from({ length: 24 }, (_, index) => {
  const at = new Date(NOW.getTime() - (23 - index) * 3_600_000);
  const next = seeded(`hour:${at.getHours()}`);
  const busy = at.getHours() >= 8 && at.getHours() <= 18 ? 1.7 : 1;
  const queries = Math.round((8_000 + next() * 3_000) * busy);
  return {
    at,
    queries,
    failed: !broken
      ? 0
      : Math.round(index > 19 ? 180 + next() * 420 : next() * 4),
    p95: Math.round((240 + next() * 180) * busy),
    inserted: Math.round((140e6 + next() * 60e6) * busy),
  };
});

export interface ErrorTotal extends ErrorKind {
  count: number;
  last: Date;
  hash?: string;
}

/** Grouped by exception code, over the last 24 hours. */
export const errorTotals: ErrorTotal[] = !broken
  ? []
  : [errors.parts, errors.memory, errors.timeout, errors.table].map((error) => {
      const matching = patterns.filter(
        (pattern) => pattern.failed && failureOf(pattern).code === error.code,
      );
      return {
        ...error,
        count: matching.reduce((sum, pattern) => sum + pattern.failed, 0),
        last:
          executions.find((item) => item.error?.code === error.code)?.at ??
          ago(1),
        hash: matching[0]?.hash,
      };
    });
