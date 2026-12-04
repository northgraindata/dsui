/*
 * Invented objects, shaped like `duckdb_tables`, `duckdb_views`,
 * `duckdb_functions` (macros), `duckdb_sequences`, `duckdb_columns`,
 * `duckdb_constraints`, `duckdb_indexes` and `pragma_storage_info`.
 */
import { seeded } from "../shared/format";
import { connection } from "./access";

export type Kind = "table" | "view" | "macro" | "sequence";

export interface Column {
  name: string;
  type: string;
  nullable: boolean;
  primary?: boolean;
  /** From `pragma_storage_info`; the method most of its segments use. */
  compression?: string;
}

export interface Item {
  key: string;
  database: string;
  schema: string;
  name: string;
  kind: Kind;
  columns: Column[];
  /** `estimated_size`. */
  rows?: number;
  indexes: { name: string; sql: string }[];
  /** A macro's parameters. */
  parameters?: string;
  definition?: string;
  sequence?: { start: number; increment: number; last: number };
}

/** The database a statement reaches without naming it. */
export const MAIN = {
  file: "warehouse",
  memory: "memory",
  quack: "analytics",
}[connection];

const shapes: Record<string, [string, string][]> = {
  orders: [
    ["order_id", "BIGINT"],
    ["customer_id", "BIGINT"],
    ["ordered_at", "TIMESTAMP"],
    ["status", "VARCHAR"],
    ["country", "VARCHAR"],
    ["currency", "VARCHAR"],
    ["amount", "DECIMAL(18,2)"],
    ["note", "VARCHAR"],
  ],
  people: [
    ["customer_id", "BIGINT"],
    ["email", "VARCHAR"],
    ["plan", "VARCHAR"],
    ["country", "VARCHAR"],
    ["created_on", "DATE"],
    ["lifetime_value", "DOUBLE"],
  ],
  events: [
    ["event_id", "UUID"],
    ["happened_at", "TIMESTAMP"],
    ["event", "VARCHAR"],
    ["customer_id", "BIGINT"],
    ["device", "VARCHAR"],
    ["url", "VARCHAR"],
    ["properties", "JSON"],
  ],
  daily: [
    ["day", "DATE"],
    ["country", "VARCHAR"],
    ["orders", "BIGINT"],
    ["revenue", "DECIMAL(18,2)"],
  ],
};

const compressions: Record<string, string> = {
  VARCHAR: "Dictionary",
  UUID: "Uncompressed",
  DOUBLE: "ALP",
  JSON: "FSST",
};

const columnsOf = (shape: string, stored: boolean): Column[] =>
  (shapes[shape] ?? []).map(([name, type], at) => ({
    name,
    type,
    nullable: at > 0 && name !== "customer_id",
    compression: stored
      ? name === "email" || name === "note" || name === "url"
        ? "FSST"
        : (compressions[type] ?? "BitPacking")
      : undefined,
  }));

function table(
  database: string,
  schema: string,
  name: string,
  shape: string,
  rows: number,
  extra: Partial<Item> = {},
): Item {
  return {
    key: `${database}.${schema}.${name}`,
    database,
    schema,
    name,
    kind: "table",
    columns: columnsOf(shape, true),
    rows,
    indexes: [],
    ...extra,
  };
}

const view = (database: string, schema: string, name: string, from: string) =>
  table(database, schema, name, "daily", 0, {
    kind: "view",
    rows: undefined,
    columns: columnsOf("daily", false),
    definition: `CREATE VIEW ${schema}.${name} AS\nSELECT ordered_at::DATE AS day, country, count(*) AS orders, sum(amount) AS revenue\nFROM ${from}\nGROUP BY ALL;`,
  });

function keyed(item: Item, column: string): Item {
  return {
    ...item,
    columns: item.columns.map((entry) =>
      entry.name === column
        ? { ...entry, primary: true, nullable: false }
        : entry,
    ),
  };
}

function warehouse(database: string): Item[] {
  const sources = [
    "shopify",
    "stripe",
    "hubspot",
    "zendesk",
    "segment",
    "netsuite",
  ];
  const feeds: [string, string, number][] = [
    ["orders", "orders", 18_400_000],
    ["customers", "people", 940_000],
    ["events", "events", 212_000_000],
    ["refunds", "orders", 410_000],
    ["subscriptions", "orders", 1_250_000],
  ];
  const raw = sources.flatMap((source) =>
    feeds.map(([feed, shape, rows]) => {
      const next = seeded(`${source}.${feed}`);
      return table(
        database,
        "raw",
        `${source}_${feed}`,
        shape,
        Math.round(rows * (0.02 + next() * 0.4)),
      );
    }),
  );
  const staging = sources.flatMap((source) =>
    feeds
      .slice(0, 4)
      .map(([feed]) =>
        view(
          database,
          "staging",
          `stg_${source}__${feed}`,
          `raw.${source}_${feed}`,
        ),
      ),
  );
  const marts = [
    keyed(
      table(database, "marts", "dim_customers", "people", 1_184_000),
      "customer_id",
    ),
    keyed(
      table(database, "marts", "fct_orders", "orders", 24_600_000, {
        indexes: [
          {
            name: "idx_fct_orders_customer",
            sql: "CREATE INDEX idx_fct_orders_customer ON marts.fct_orders(customer_id);",
          },
        ],
      }),
      "order_id",
    ),
    table(database, "marts", "fct_events", "events", 318_000_000),
    table(database, "marts", "revenue_daily", "daily", 41_000),
    ...["finance", "marketing", "support", "product"].flatMap((team) =>
      ["daily", "weekly", "monthly"].map((grain) =>
        table(
          database,
          "marts",
          `${team}_summary_${grain}`,
          "daily",
          Math.round(900 + seeded(team + grain)() * 60_000),
        ),
      ),
    ),
    view(database, "marts", "revenue_last_30_days", "marts.fct_orders"),
  ];
  const macros: Item[] = [
    [
      "to_eur",
      "amount, currency",
      "amount * (SELECT rate FROM reference.main.fx_rates r WHERE r.currency = currency)",
    ],
    ["is_business_day", "d", "dayofweek(d) NOT IN (0, 6)"],
    ["email_domain", "email", "split_part(email, '@', 2)"],
  ].map(([name = "", parameters = "", body = ""]) => ({
    key: `${database}.main.${name}`,
    database,
    schema: "main",
    name,
    kind: "macro",
    columns: [],
    indexes: [],
    parameters,
    definition: `CREATE MACRO main.${name}(${parameters}) AS ${body};`,
  }));
  const sequences: Item[] = [
    ["invoice_number", 1000, 1, 48_211],
    ["batch_id", 1, 1, 9_340],
  ].map(([name, start, increment, last]) => ({
    key: `${database}.main.${name}`,
    database,
    schema: "main",
    name: String(name),
    kind: "sequence",
    columns: [],
    indexes: [],
    sequence: {
      start: Number(start),
      increment: Number(increment),
      last: Number(last),
    },
    definition: `CREATE SEQUENCE main.${name} INCREMENT BY ${increment} START ${start};`,
  }));
  return [...marts, ...raw, ...staging, ...macros, ...sequences];
}

const catalogs: Record<typeof connection, () => Item[]> = {
  file: () => [
    ...warehouse("warehouse"),
    table("reference", "main", "fx_rates", "daily", 18_250),
    table("reference", "main", "countries", "people", 249),
  ],
  memory: () => [
    table("memory", "main", "orders_import", "orders", 184_220),
    table("memory", "main", "customers_import", "people", 12_480),
    view("memory", "main", "orders_by_day", "orders_import"),
  ],
  quack: () => warehouse("analytics"),
};

export const items: Item[] = catalogs[connection]();
export const itemByKey = new Map(items.map((item) => [item.key, item]));
export const databaseNames = [...new Set(items.map((item) => item.database))];
export const schemaNames = [...new Set(items.map((item) => item.schema))];

/** How a statement names an object. */
export const qualified = (item: Item) =>
  item.database === MAIN ? `${item.schema}.${item.name}` : item.key;

export function ddlOf(item: Item) {
  if (item.definition) return item.definition;
  const lines = item.columns.map(
    (column) =>
      `  ${column.name} ${column.type}${column.primary ? " PRIMARY KEY" : column.nullable ? "" : " NOT NULL"}`,
  );
  return [
    `CREATE TABLE ${item.schema}.${item.name}(\n${lines.join(",\n")}\n);`,
    ...item.indexes.map((index) => index.sql),
  ].join("\n");
}
