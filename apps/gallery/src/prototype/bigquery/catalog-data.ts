/*
 * Invented objects, shaped like `INFORMATION_SCHEMA.TABLES`, `COLUMNS`,
 * `PARTITIONS` and `TABLE_STORAGE`.
 */
import { seeded } from "../shared/format";
import { ago, NOW } from "../shared/time";
import { broken } from "./access";
import { PROJECT } from "./data";
import type { Stored } from "./money";

export type Kind =
  | "table"
  | "view"
  | "materialized"
  | "external"
  | "snapshot"
  | "function"
  | "procedure"
  | "model";

/** The kinds that have columns and rows. */
export const columnar = new Set<Kind>([
  "table",
  "view",
  "materialized",
  "external",
  "snapshot",
]);
/** `tabledata.list` reads stored rows without a query, so it costs nothing. */
export const freeToRead = new Set<Kind>(["table", "snapshot"]);

export interface Column {
  name: string;
  type: string;
  badges: string[];
}

export interface Item {
  key: string;
  project: string;
  dataset: string;
  name: string;
  kind: Kind;
  rows?: number;
  bytes?: number;
  physical?: number;
  partitionedBy?: string;
  requireFilter?: boolean;
  clusteredBy?: string;
  expires?: Date;
  altered: Date;
  columns: Column[];
  definition?: string;
  problem?: { label: string; cause: string };
  /** How often it normally changes, in hours, as its history shows. */
  every?: number;
}

export const projects = [PROJECT, "acme-raw"];

const column = (text: string): Column => {
  const [name = "", type = "", ...badges] = text.split(" ");
  return { name, type, badges };
};

const shapes: Record<string, string[]> = {
  events: [
    "event_date DATE",
    "event_timestamp TIMESTAMP",
    "event_name STRING",
    "user_pseudo_id STRING",
    "event_params RECORD REPEATED",
    "event_params.key STRING",
    "event_params.value RECORD",
    "event_params.value.string_value STRING",
    "event_params.value.int_value INT64",
    "device RECORD",
    "device.category STRING",
    "device.operating_system STRING",
    "geo RECORD",
    "geo.country STRING",
  ],
  orders: [
    "order_id INT64 REQUIRED",
    "customer_id INT64",
    "order_date DATE",
    "status STRING",
    "total_price NUMERIC",
    "loaded_at TIMESTAMP",
  ],
  customers: [
    "customer_id INT64 REQUIRED",
    "email STRING",
    "segment STRING",
    "country STRING",
    "created_at TIMESTAMP",
  ],
  ads: [
    "campaign_id INT64",
    "segments_date DATE",
    "impressions INT64",
    "clicks INT64",
    "cost_micros INT64",
  ],
  daily: ["day DATE", "revenue NUMERIC", "orders INT64"],
};

type Spec = Partial<Item> & {
  dataset: string;
  name: string;
  kind?: Kind;
  shape?: keyof typeof shapes;
  gib?: number;
  project?: string;
};

const specs: Spec[] = [
  {
    dataset: "analytics",
    name: "events",
    shape: "events",
    gib: 2_140,
    rows: 4_812_000_000,
    partitionedBy: "event_date",
    clusteredBy: "event_name, user_pseudo_id",
  },
  {
    dataset: "analytics",
    name: "events_snapshot_q3",
    kind: "snapshot",
    shape: "events",
    gib: 610,
    rows: 1_402_000_000,
    partitionedBy: "event_date",
    expires: ago(-1440 * 40),
  },
  {
    dataset: "analytics",
    name: "sessions",
    kind: "view",
    shape: "events",
    definition:
      "SELECT *\nFROM `acme-analytics.analytics.events`\nWHERE event_name = 'session_start'",
  },
  {
    dataset: "marts",
    name: "fct_orders",
    every: 2,
    altered: ago(70),
    shape: "orders",
    gib: 214,
    rows: 18_420_117,
    partitionedBy: "order_date",
    requireFilter: true,
    clusteredBy: "customer_id",
  },
  {
    dataset: "marts",
    name: "dim_customers",
    shape: "customers",
    gib: 1.8,
    rows: 2_104_330,
  },
  {
    dataset: "marts",
    name: "customer_ltv",
    shape: "customers",
    gib: 0.4,
    rows: 2_090_115,
    every: 24,
    altered: ago(broken ? 4_355 : 600),
  },
  {
    dataset: "marts",
    name: "daily_revenue",
    shape: "daily",
    gib: 0.002,
    rows: 1_428,
  },
  {
    dataset: "marts",
    name: "revenue_by_day_mv",
    kind: "materialized",
    shape: "daily",
    gib: 0.001,
    rows: 1_428,
    definition:
      "SELECT order_date AS day, SUM(total_price) AS revenue, COUNT(*) AS orders\nFROM `acme-analytics.marts.fct_orders`\nGROUP BY day",
    ...(broken
      ? {
          problem: {
            label: "Refresh failing",
            cause:
              "invalidQuery: Column order_date was removed from marts.fct_orders; queries read the base table until this is fixed.",
          },
        }
      : {}),
  },
  {
    dataset: "marts",
    name: "order_margin",
    kind: "function",
    definition:
      "CREATE FUNCTION `acme-analytics.marts.order_margin`(price NUMERIC, cost NUMERIC)\nRETURNS NUMERIC\nAS (price - cost)",
  },
  {
    dataset: "marts",
    name: "backfill_orders",
    kind: "procedure",
    definition:
      "CREATE PROCEDURE `acme-analytics.marts.backfill_orders`(since DATE)\nBEGIN\n  DELETE FROM `acme-analytics.marts.fct_orders` WHERE order_date >= since;\nEND",
  },
  { dataset: "marts", name: "churn_model", kind: "model" },
  {
    dataset: "marketing",
    name: "ads_stats",
    every: 24,
    altered: ago(broken ? 2_915 : 480),
    shape: "ads",
    gib: 96,
    rows: 212_400_000,
    partitionedBy: "segments_date",
  },
  {
    dataset: "marketing",
    name: "budget_sheet",
    kind: "external",
    shape: "ads",
    definition:
      "CREATE EXTERNAL TABLE `acme-analytics.marketing.budget_sheet`\nOPTIONS (format = 'GOOGLE_SHEETS', uris = ['https://docs.google.com/spreadsheets/d/…'])",
  },
  {
    dataset: "staging",
    name: "stg_orders",
    kind: "view",
    shape: "orders",
    definition: "SELECT *\nFROM `acme-raw.shop.orders`\nWHERE NOT is_test",
  },
  {
    dataset: "sandbox",
    name: "marta_export",
    shape: "customers",
    gib: 48,
    rows: 31_000_000,
    expires: ago(-1440 * 2),
  },
  {
    project: "acme-raw",
    dataset: "shop",
    name: "orders",
    shape: "orders",
    gib: 188,
    rows: 19_002_441,
    partitionedBy: "order_date",
  },
  {
    project: "acme-raw",
    dataset: "shop",
    name: "customers",
    shape: "customers",
    gib: 2.4,
    rows: 2_240_001,
  },
  {
    project: "acme-raw",
    dataset: "files",
    name: "invoices",
    kind: "external",
    shape: "orders",
  },
];

const GIB = 1024 ** 3;

export const items: Item[] = specs.map(({ shape, gib, ...spec }) => {
  const project = spec.project ?? PROJECT;
  const next = seeded(`${spec.dataset}.${spec.name}`);
  const bytes = gib === undefined ? undefined : Math.round(gib * GIB);
  return {
    ...spec,
    kind: spec.kind ?? "table",
    project,
    key: `${project}.${spec.dataset}.${spec.name}`,
    bytes,
    physical:
      bytes === undefined
        ? undefined
        : Math.round(bytes * (0.12 + next() * 0.25)),
    altered: spec.altered ?? ago(Math.round(next() * 6_000)),
    columns: shape ? (shapes[shape] as string[]).map(column) : [],
  };
});

/** Tables that should have changed by now and have not. */
export const stale = () =>
  items.filter(
    (item) =>
      item.every &&
      NOW.getTime() - item.altered.getTime() > item.every * 5_400_000,
  );

export const itemByKey = new Map(items.map((item) => [item.key, item]));

export function ddlOf(item: Item) {
  if (item.definition?.startsWith("CREATE")) return item.definition;
  if (item.definition)
    return `CREATE ${item.kind === "materialized" ? "MATERIALIZED VIEW" : "VIEW"} \`${item.key}\`\nAS\n${item.definition};`;
  const fields = item.columns
    .filter((c) => !c.name.includes("."))
    .map((c) => `  ${c.name} ${c.type === "RECORD" ? "STRUCT<…>" : c.type}`)
    .join(",\n");
  return [
    `CREATE ${item.kind === "external" ? "EXTERNAL " : item.kind === "snapshot" ? "SNAPSHOT " : ""}TABLE \`${item.key}\`${fields ? ` (\n${fields}\n)` : ""}`,
    item.partitionedBy ? `PARTITION BY ${item.partitionedBy}` : "",
    item.clusteredBy ? `CLUSTER BY ${item.clusteredBy}` : "",
    item.requireFilter ? "OPTIONS (require_partition_filter = TRUE)" : "",
  ]
    .filter(Boolean)
    .join("\n")
    .concat(";");
}

export function partitionsOf(item: Item) {
  if (!item.partitionedBy) return [];
  return Array.from({ length: 140 }, (_, at) => {
    const next = seeded(`${item.key}:${at}`);
    const day = ago(at * 1440);
    const share = (0.5 + next()) / 140;
    return {
      id: day.toISOString().slice(0, 10).replaceAll("-", ""),
      rows: Math.round((item.rows ?? 0) * share),
      bytes: Math.round((item.bytes ?? 0) * share),
      modified: at < 2 ? ago(40 + at * 600) : day,
      /** Untouched for 90 days, a partition is billed at half price. */
      longTerm: at >= 90,
    };
  });
}

/** What each dataset stores, as `TABLE_STORAGE` sums it up. */
export const datasetStorage = [...new Set(items.map((item) => item.dataset))]
  .map((dataset) => {
    const inside = items.filter((item) => item.dataset === dataset);
    const logical = inside.reduce((sum, item) => sum + (item.bytes ?? 0), 0);
    const physical = inside.reduce(
      (sum, item) => sum + (item.physical ?? 0),
      0,
    );
    const old = dataset === "analytics" || dataset === "shop" ? 0.6 : 0.2;
    return {
      dataset,
      project: inside[0]?.project ?? PROJECT,
      logical,
      physical,
      stored: {
        activeLogical: logical * (1 - old),
        longTermLogical: logical * old,
        activePhysical: physical * (1 - old),
        longTermPhysical: physical * old,
      } satisfies Stored,
    };
  })
  .filter((item) => item.logical > GIB / 10);
