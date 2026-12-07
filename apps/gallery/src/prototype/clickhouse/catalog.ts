/*
 * An invented company's catalog, in the shapes of `system.tables`,
 * `system.columns` and `system.parts`.
 */

import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";

export type Kind = "table" | "view" | "materialized-view" | "dictionary";

export interface Column {
  name: string;
  type: string;
  compressed: number;
  uncompressed: number;
  codec?: string;
  comment?: string;
  nullable?: boolean;
}

export interface Partition {
  id: string;
  parts: number;
  rows: number;
  bytes: number;
  modified: Date;
}

export interface Table {
  key: string;
  database: string;
  name: string;
  kind: Kind;
  engine: string;
  comment?: string;
  rows: number;
  compressed: number;
  uncompressed: number;
  columns: Column[];
  partitions: Partition[];
  partitionBy?: string;
  orderBy?: string;
  ttl?: string;
  /** Materialized views that read each insert into this table. */
  feeds: string[];
  /** What a view reads, and where a materialized view writes. */
  reads: string[];
  writes?: string;
  /** Written by people, for a view. */
  select?: string;
  modified: Date;
}

export const databases = [
  { name: "analytics", engine: "Atomic" },
  { name: "billing", engine: "Atomic" },
  { name: "events", engine: "Atomic" },
  { name: "logs", engine: "Atomic" },
  { name: "marketing", engine: "Atomic" },
  { name: "ml_features", engine: "Atomic" },
  { name: "raw", engine: "Atomic" },
];

type ColumnSpec = [
  name: string,
  type: string,
  bytesPerRow: number,
  ratio: number,
  extra?: { codec?: string; comment?: string },
];

const common: Record<string, ColumnSpec[]> = {
  event: [
    ["ts", "DateTime64(3)", 8, 3.1, { codec: "Delta, ZSTD(1)" }],
    ["tenant_id", "UInt32", 4, 180],
    ["user_id", "UInt64", 8, 4.2],
    ["session_id", "UUID", 16, 1.1],
    ["event", "LowCardinality(String)", 2, 90],
    ["country", "LowCardinality(String)", 2, 120],
    ["device", "LowCardinality(String)", 2, 140],
    ["url", "String", 74, 7.4, { codec: "ZSTD(3)" }],
    [
      "properties",
      "String",
      310,
      5.8,
      { codec: "ZSTD(3)", comment: "JSON as sent by the client" },
    ],
  ],
  log: [
    ["timestamp", "DateTime64(9)", 8, 2.6, { codec: "Delta, ZSTD(1)" }],
    ["service", "LowCardinality(String)", 2, 160],
    ["level", "LowCardinality(String)", 1, 150],
    ["trace_id", "String", 33, 1.3],
    ["message", "String", 190, 9.2, { codec: "ZSTD(1)" }],
    ["attributes", "Map(String, String)", 240, 11],
  ],
  money: [
    ["day", "Date", 2, 40],
    ["account_id", "UInt64", 8, 12],
    ["plan", "LowCardinality(String)", 2, 80],
    ["currency", "FixedString(3)", 3, 96],
    ["amount", "Decimal(18, 4)", 8, 3.4],
    ["updated_at", "DateTime", 4, 2.2],
  ],
  rollup: [
    ["day", "Date", 2, 60],
    ["tenant_id", "UInt32", 4, 90],
    ["country", "LowCardinality(String)", 2, 75],
    ["events", "UInt64", 8, 4.8],
    ["users", "AggregateFunction(uniq, UInt64)", 420, 2.1],
  ],
};

interface Spec {
  database: string;
  name: string;
  shape: keyof typeof common;
  rows: number;
  engine?: string;
  comment?: string;
  partitionBy?: string;
  orderBy?: string;
  ttl?: string;
}

const monthly = "toYYYYMM(ts)";
const named: Spec[] = [
  {
    database: "events",
    name: "events",
    shape: "event",
    rows: 41_800_000_000,
    engine: "ReplicatedMergeTree",
    comment: "Every product event, one row each.",
    partitionBy: monthly,
    orderBy: "(tenant_id, event, ts)",
    ttl: "toDateTime(ts) + toIntervalMonth(18)",
  },
  {
    database: "events",
    name: "events_distributed",
    shape: "event",
    rows: 0,
    engine: "Distributed",
    comment: "Query this one: it reads every shard.",
  },
  {
    database: "events",
    name: "sessions",
    shape: "event",
    rows: 3_200_000_000,
    engine: "ReplicatedReplacingMergeTree",
    partitionBy: monthly,
    orderBy: "(tenant_id, session_id)",
  },
  {
    database: "raw",
    name: "clickstream",
    shape: "event",
    rows: 9_600_000_000,
    engine: "MergeTree",
    partitionBy: "toYYYYMMDD(ts)",
    orderBy: "(ts)",
    ttl: "toDateTime(ts) + toIntervalDay(30)",
  },
  {
    database: "raw",
    name: "webhook_deliveries",
    shape: "log",
    rows: 148_000_000,
    engine: "MergeTree",
    orderBy: "(service, timestamp)",
  },
  {
    database: "logs",
    name: "application",
    shape: "log",
    rows: 22_400_000_000,
    engine: "ReplicatedMergeTree",
    partitionBy: "toYYYYMMDD(timestamp)",
    orderBy: "(service, level, timestamp)",
    ttl: "toDateTime(timestamp) + toIntervalDay(14)",
  },
  {
    database: "logs",
    name: "access",
    shape: "log",
    rows: 11_100_000_000,
    engine: "ReplicatedMergeTree",
    partitionBy: "toYYYYMMDD(timestamp)",
    orderBy: "(service, timestamp)",
    ttl: "toDateTime(timestamp) + toIntervalDay(30)",
  },
  {
    database: "billing",
    name: "invoices",
    shape: "money",
    rows: 18_400_000,
    engine: "ReplicatedReplacingMergeTree",
    comment: "Latest version of each invoice line.",
    partitionBy: "toYYYYMM(day)",
    orderBy: "(account_id, day)",
  },
  {
    database: "billing",
    name: "usage_daily",
    shape: "money",
    rows: 96_000_000,
    engine: "ReplicatedSummingMergeTree",
    partitionBy: "toYYYYMM(day)",
    orderBy: "(account_id, plan, day)",
  },
  {
    database: "analytics",
    name: "daily_active_users",
    shape: "rollup",
    rows: 41_000_000,
    engine: "ReplicatedAggregatingMergeTree",
    comment: "Filled by a materialized view on events.events.",
    orderBy: "(tenant_id, day, country)",
  },
  {
    database: "analytics",
    name: "daily_revenue",
    shape: "money",
    rows: 7_800_000,
    engine: "ReplicatedSummingMergeTree",
    orderBy: "(plan, day)",
  },
  {
    database: "marketing",
    name: "campaign_touches",
    shape: "event",
    rows: 612_000_000,
    engine: "ReplacingMergeTree",
    partitionBy: monthly,
    orderBy: "(tenant_id, user_id, ts)",
  },
];

const stems: Record<string, [shape: keyof typeof common, names: string[]]> = {
  analytics: [
    "rollup",
    ["funnel", "retention", "feature_usage", "activation", "conversion", "nps"],
  ],
  billing: ["money", ["credits", "refunds", "subscriptions", "tax_lines"]],
  events: ["event", ["page_views", "api_calls", "experiments", "errors"]],
  logs: ["log", ["audit", "worker", "ingest", "edge", "scheduler"]],
  marketing: ["event", ["email_sends", "ad_clicks", "attribution", "utm"]],
  ml_features: [
    "rollup",
    ["churn", "ltv", "fraud", "recommendation", "propensity"],
  ],
  raw: ["event", ["segment", "stripe", "hubspot", "salesforce", "zendesk"]],
};
const suffixes = ["daily", "hourly", "weekly", "v2", "by_country", "snapshot"];

const generated: Spec[] = Object.entries(stems).flatMap(
  ([database, [shape, names]]) =>
    names.flatMap((stem) => {
      const next = seeded(`${database}.${stem}`);
      return suffixes.slice(0, 3 + Math.floor(next() * 4)).map((suffix) => ({
        database,
        name: `${stem}_${suffix}`,
        shape,
        rows: Math.round(10 ** (3.5 + next() * 5)),
        engine:
          next() > 0.7 ? "ReplicatedReplacingMergeTree" : "ReplicatedMergeTree",
        partitionBy:
          shape === "money" || shape === "rollup" ? "toYYYYMM(day)" : undefined,
        orderBy:
          shape === "log"
            ? "(service, timestamp)"
            : shape === "event"
              ? "(tenant_id, ts)"
              : "(day)",
      }));
    }),
);

const monthIds = ["202611", "202610", "202609", "202608", "202607", "202606"];
const dayIds = Array.from(
  { length: 14 },
  (_, index) => `202611${String(27 - index).padStart(2, "0")}`,
);

/** The table whose inserts outrun its merges. */
export const CROWDED = "raw.clickstream";

function build(spec: Spec): Table {
  const key = `${spec.database}.${spec.name}`;
  const next = seeded(key);
  const columns: Column[] = (common[spec.shape] ?? []).map(
    ([name, type, perRow, base, extra]) => {
      const uncompressed = Math.round(spec.rows * perRow);
      return {
        name,
        type,
        uncompressed,
        compressed: Math.round(uncompressed / (base * (0.8 + next() * 0.4))),
        ...extra,
      };
    },
  );
  const total = (field: "compressed" | "uncompressed") =>
    columns.reduce((sum, column) => sum + column[field], 0);
  const daily = spec.partitionBy?.includes("YYYYMMDD");
  const ids = !spec.rows
    ? []
    : spec.partitionBy
      ? daily
        ? dayIds
        : monthIds
      : ["all"];
  const weights = ids.map(() => 0.6 + next() * 0.8);
  const sum = weights.reduce((a, b) => a + b, 0);
  const partitions = ids.map((id, index) => {
    const share = (weights[index] ?? 1) / sum;
    const crowded = broken && key === CROWDED && index === 0;
    return {
      id,
      parts: crowded ? 2847 : 1 + Math.floor(next() * (index ? 6 : 28)),
      rows: Math.round(spec.rows * share),
      bytes: Math.round(total("compressed") * share),
      modified: ago(index ? index * (daily ? 1440 : 43_200) : next() * 6),
    };
  });
  return {
    key,
    database: spec.database,
    name: spec.name,
    kind: "table",
    engine: spec.engine ?? "MergeTree",
    comment: spec.comment,
    rows: spec.rows,
    compressed: spec.rows ? total("compressed") : 0,
    uncompressed: spec.rows ? total("uncompressed") : 0,
    columns,
    partitions,
    partitionBy: spec.partitionBy,
    orderBy: spec.orderBy,
    ttl: spec.ttl,
    feeds: [],
    reads: [],
    modified: ago(60 * 24 * (1 + Math.floor(next() * 300))),
  };
}

const plain = (name: string, type: string): Column => ({
  name,
  type,
  compressed: 0,
  uncompressed: 0,
});

function logical(
  key: string,
  kind: Kind,
  engine: string,
  fields: Partial<Table> & { columns: Column[] },
): Table {
  const [database = "", name = ""] = key.split(".");
  return {
    key,
    database,
    name,
    kind,
    engine,
    rows: 0,
    compressed: 0,
    uncompressed: 0,
    partitions: [],
    feeds: [],
    reads: [],
    modified: ago(60 * 24 * 40),
    ...fields,
  };
}

const views: Table[] = [
  logical(
    "analytics.daily_active_users_mv",
    "materialized-view",
    "MaterializedView",
    {
      columns: [
        plain("day", "Date"),
        plain("tenant_id", "UInt32"),
        plain("country", "LowCardinality(String)"),
        plain("events", "UInt64"),
        plain("users", "AggregateFunction(uniq, UInt64)"),
      ],
      reads: ["events.events"],
      writes: "analytics.daily_active_users",
      select:
        "SELECT toDate(ts) AS day, tenant_id, country,\n       count() AS events, uniqState(user_id) AS users\nFROM events.events\nGROUP BY day, tenant_id, country",
    },
  ),
  logical(
    "analytics.daily_revenue_mv",
    "materialized-view",
    "MaterializedView",
    {
      columns: [
        plain("day", "Date"),
        plain("plan", "LowCardinality(String)"),
        plain("amount", "Decimal(38, 4)"),
      ],
      reads: ["billing.invoices", "billing.plan_prices"],
      writes: "analytics.daily_revenue",
      select:
        "SELECT day, plan,\n       sum(amount * dictGet('billing.plan_prices', 'multiplier', plan)) AS amount\nFROM billing.invoices\nGROUP BY day, plan",
    },
  ),
  logical("events.sessions_mv", "materialized-view", "MaterializedView", {
    columns: [plain("tenant_id", "UInt32"), plain("session_id", "UUID")],
    reads: ["events.events"],
    writes: "events.sessions",
    select:
      "SELECT tenant_id, session_id, min(ts) AS started\nFROM events.events\nGROUP BY tenant_id, session_id",
  }),
  logical(
    "events.from_clickstream_mv",
    "materialized-view",
    "MaterializedView",
    {
      columns: [plain("ts", "DateTime64(3)"), plain("user_id", "UInt64")],
      reads: ["raw.clickstream"],
      writes: "events.events",
      select: "SELECT * FROM raw.clickstream\nWHERE event != ''",
    },
  ),
  logical("billing.open_invoices", "view", "View", {
    columns: [plain("account_id", "UInt64"), plain("amount", "Decimal(18, 4)")],
    reads: ["billing.invoices"],
    select:
      "SELECT account_id, sum(amount) AS amount\nFROM billing.invoices FINAL\nGROUP BY account_id",
  }),
  logical("analytics.board_kpis", "view", "View", {
    comment: "What the weekly board pack reads.",
    columns: [plain("day", "Date"), plain("revenue", "Decimal(38, 4)")],
    reads: ["analytics.daily_revenue", "analytics.daily_active_users"],
    select:
      "SELECT day, sum(amount) AS revenue\nFROM analytics.daily_revenue\nGROUP BY day",
  }),
  logical("billing.plan_prices", "dictionary", "Dictionary", {
    columns: [plain("plan", "String"), plain("multiplier", "Float64")],
  }),
  logical("marketing.campaign_names", "dictionary", "Dictionary", {
    columns: [plain("campaign_id", "UInt64"), plain("name", "String")],
  }),
  logical("events.geo_regions", "dictionary", "Dictionary", {
    columns: [plain("country", "String"), plain("region", "String")],
  }),
];

export const tables: Table[] = [...named, ...generated]
  .map(build)
  .concat(views)
  .sort((a, b) => a.key.localeCompare(b.key));

export const tableByKey = new Map(tables.map((table) => [table.key, table]));

for (const view of views) {
  if (view.kind !== "materialized-view") continue;
  // A materialized view runs on inserts into the table it selects from.
  tableByKey.get(view.reads[0] ?? "")?.feeds.push(view.key);
}

export const partsOf = (table: Table) =>
  table.partitions.reduce((sum, partition) => sum + partition.parts, 0);
export const fullestOf = (table: Table) =>
  Math.max(0, ...table.partitions.map((partition) => partition.parts));

export const isMergeTree = (table: Table) => table.engine.includes("MergeTree");

export function ddlOf(table: Table) {
  const columns = table.columns
    .map(
      (column) =>
        `    \`${column.name}\` ${column.type}${column.codec ? ` CODEC(${column.codec})` : ""}${column.comment ? ` COMMENT '${column.comment}'` : ""}`,
    )
    .join(",\n");
  if (table.kind === "materialized-view")
    return `CREATE MATERIALIZED VIEW ${table.key} TO ${table.writes}\n(\n${columns}\n)\nAS ${table.select}`;
  if (table.kind === "view")
    return `CREATE VIEW ${table.key}\n(\n${columns}\n)\nAS ${table.select}`;
  if (table.kind === "dictionary")
    return `CREATE DICTIONARY ${table.key}\n(\n${columns}\n)\nPRIMARY KEY ${table.columns[0]?.name}\nSOURCE(CLICKHOUSE(TABLE '${table.name}_source' DB '${table.database}'))\nLAYOUT(HASHED())\nLIFETIME(MIN 300 MAX 600)`;
  const engine =
    table.engine === "Distributed"
      ? "Distributed('prod', 'events', 'events', cityHash64(tenant_id))"
      : table.engine.startsWith("Replicated")
        ? `${table.engine}('/clickhouse/tables/{shard}/${table.database}/${table.name}', '{replica}')`
        : table.engine;
  return [
    `CREATE TABLE ${table.key}\n(\n${columns}\n)`,
    `ENGINE = ${engine}`,
    table.partitionBy ? `PARTITION BY ${table.partitionBy}` : "",
    table.orderBy ? `ORDER BY ${table.orderBy}` : "",
    table.ttl ? `TTL ${table.ttl}` : "",
    table.engine === "Distributed" ? "" : "SETTINGS index_granularity = 8192",
    table.comment ? `COMMENT '${table.comment}'` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
