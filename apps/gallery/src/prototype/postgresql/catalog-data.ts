/*
 * Invented objects, shaped like `pg_class`, `pg_attribute`, `pg_index`,
 * `pg_constraint`, `pg_inherits`, `pg_depend` and `pg_stat_user_tables`.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";

export type Kind =
  | "table"
  | "partitioned"
  | "view"
  | "matview"
  | "foreign"
  | "sequence"
  | "function";

export interface Column {
  name: string;
  type: string;
  nullable: boolean;
  badges: string[];
  /** `avg_width` from `pg_stats`, in bytes. */
  width?: number;
  /** `attstorage`: whether large values are compressed or moved out of line. */
  toast?: string;
}

export interface Index {
  name: string;
  definition: string;
  size: number;
  /** `idx_scan` since the statistics were reset. */
  scans: number;
  valid: boolean;
  primary?: boolean;
}

export interface Constraint {
  name: string;
  type: string;
  definition: string;
}

export interface Vacuum {
  live: number;
  dead: number;
  autovacuum: boolean;
  lastVacuum?: Date;
  lastAutovacuum?: Date;
  lastAnalyze?: Date;
}

export interface Item {
  key: string;
  database: string;
  schema: string;
  name: string;
  kind: Kind;
  columns: Column[];
  /** `reltuples`, an estimate. */
  rows?: number;
  /** `pg_total_relation_size`. */
  size?: number;
  indexes: Index[];
  constraints: Constraint[];
  referencedBy: string[];
  partitions: { name: string; bounds: string; rows: number; size: number }[];
  /** What a view's definition depends on. */
  reads: string[];
  vacuum?: Vacuum;
  definition?: string;
}

export const databases = ["app", "analytics", "billing_legacy"];
export const MAIN = "app";

const shapes: Record<string, [string, string, number][]> = {
  accounts: [
    ["id", "bigint", 8],
    ["email", "text", 24],
    ["plan", "text", 6],
    ["country", "character(2)", 3],
    ["created_at", "timestamp with time zone", 8],
    ["settings", "jsonb", 312],
  ],
  orders: [
    ["id", "bigint", 8],
    ["account_id", "bigint", 8],
    ["status", "text", 8],
    ["currency", "character(3)", 4],
    ["amount", "numeric(12,2)", 6],
    ["created_at", "timestamp with time zone", 8],
    ["note", "text", 41],
  ],
  events: [
    ["id", "uuid", 16],
    ["account_id", "bigint", 8],
    ["event", "text", 12],
    ["device", "text", 7],
    ["happened_at", "timestamp with time zone", 8],
    ["payload", "jsonb", 486],
  ],
  daily: [
    ["day", "date", 4],
    ["plan", "text", 6],
    ["orders", "bigint", 8],
    ["revenue", "numeric", 9],
  ],
};

const empty = {
  indexes: [],
  constraints: [],
  referencedBy: [],
  partitions: [],
  reads: [],
};

function table(
  database: string,
  schema: string,
  name: string,
  shape: string,
  rows: number,
  extra: Partial<Item> = {},
): Item {
  const next = seeded(`${database}.${schema}.${name}`);
  const columns: Column[] = (shapes[shape] ?? []).map(
    ([column, type, width], at) => ({
      name: column,
      type,
      width,
      toast: /text|jsonb|numeric/.test(type)
        ? type === "numeric(12,2)" || type === "numeric"
          ? "Main"
          : "Extended"
        : "Plain",
      nullable: at > 0 && !["account_id", "email"].includes(column),
      badges:
        at === 0 && shape !== "daily"
          ? ["Primary key"]
          : column === "account_id"
            ? ["Foreign key"]
            : column === "email"
              ? ["Unique"]
              : [],
    }),
  );
  const size =
    rows * columns.reduce((sum, c) => sum + (c.width ?? 8), 24) * 1.4;
  const qualified = `${schema}.${name}`;
  const key = shape !== "daily";
  return {
    ...empty,
    key: `${database}.${qualified}`,
    database,
    schema,
    name,
    kind: "table",
    columns,
    rows,
    size,
    indexes: key
      ? [
          {
            name: `${name}_pkey`,
            definition: `CREATE UNIQUE INDEX ${name}_pkey ON ${qualified} USING btree (id)`,
            size: rows * 22,
            scans: Math.round(next() * 40_000_000),
            valid: true,
            primary: true,
          },
          ...(columns.some((c) => c.name === "account_id")
            ? [
                {
                  name: `${name}_account_id_idx`,
                  definition: `CREATE INDEX ${name}_account_id_idx ON ${qualified} USING btree (account_id)`,
                  size: rows * 18,
                  scans: next() > 0.8 ? 0 : Math.round(next() * 8_000_000),
                  valid: true,
                },
              ]
            : []),
        ]
      : [],
    constraints: key
      ? [
          {
            name: `${name}_pkey`,
            type: "Primary key",
            definition: "PRIMARY KEY (id)",
          },
          ...(columns.some((c) => c.name === "account_id")
            ? [
                {
                  name: `${name}_account_id_fkey`,
                  type: "Foreign key",
                  definition:
                    "FOREIGN KEY (account_id) REFERENCES auth.accounts(id)",
                },
              ]
            : []),
        ]
      : [],
    vacuum: {
      live: rows,
      dead: Math.round(rows * next() * 0.04),
      autovacuum: true,
      lastAutovacuum: ago(next() * 2_000 + 20),
      lastAnalyze: ago(next() * 900 + 10),
    },
    ...extra,
  };
}

function view(
  database: string,
  schema: string,
  name: string,
  from: string[],
  materialized = false,
  rows = 0,
): Item {
  return {
    ...table(database, schema, name, "daily", rows),
    kind: materialized ? "matview" : "view",
    rows: materialized ? rows : undefined,
    size: materialized ? rows * 60 : undefined,
    indexes: [],
    constraints: [],
    vacuum: undefined,
    reads: from.map((source) => `${database}.${source}`),
    definition: `CREATE ${materialized ? "MATERIALIZED " : ""}VIEW ${schema}.${name} AS\n SELECT o.created_at::date AS day,\n    a.plan,\n    count(*) AS orders,\n    sum(o.amount) AS revenue\n   FROM ${from[0]} o\n     JOIN ${from[1] ?? "auth.accounts"} a ON a.id = o.account_id\n  GROUP BY (o.created_at::date), a.plan;`,
  };
}

const routine = (
  database: string,
  schema: string,
  name: string,
  signature: string,
): Item => ({
  ...empty,
  key: `${database}.${schema}.${name}`,
  database,
  schema,
  name,
  kind: "function",
  columns: [],
  definition: `CREATE OR REPLACE FUNCTION ${schema}.${name}(${signature})\n RETURNS trigger\n LANGUAGE plpgsql\nAS $function$\nBEGIN\n  NEW.updated_at := now();\n  RETURN NEW;\nEND;\n$function$`,
});

const sequence = (database: string, schema: string, name: string): Item => ({
  ...empty,
  key: `${database}.${schema}.${name}`,
  database,
  schema,
  name,
  kind: "sequence",
  columns: [],
  definition: `CREATE SEQUENCE ${schema}.${name} AS bigint INCREMENT BY 1;`,
});

function app(): Item[] {
  const orders = table("app", "sales", "orders", "orders", 48_200_000);
  const accounts = table("app", "auth", "accounts", "accounts", 1_940_000);
  const logEntries = table("app", "audit", "log_entries", "events", 12_600_000);
  const events: Item = {
    ...table("app", "public", "events", "events", 214_000_000),
    kind: "partitioned",
    partitions: ["2026_11", "2026_10", "2026_09", "2026_08", "2026_07"].map(
      (month, at) => ({
        name: `public.events_${month}`,
        bounds: `${month.replace("_", "-")}-01 to the next month`,
        rows: 44_000_000 - at * 2_100_000,
        size: (31 - at) * 1024 ** 3,
      }),
    ),
  };
  const marked: Item[] = [
    {
      ...orders,
      referencedBy: ["sales.order_lines", "sales.refunds", "billing.invoices"],
      indexes: broken
        ? [
            ...orders.indexes,
            {
              name: "idx_orders_external_ref",
              definition:
                "CREATE UNIQUE INDEX idx_orders_external_ref ON sales.orders USING btree (note)",
              size: 0,
              scans: 0,
              valid: false,
            },
          ]
        : orders.indexes,
    },
    {
      ...accounts,
      referencedBy: ["sales.orders", "public.events", "billing.invoices"],
    },
    {
      ...logEntries,
      vacuum: broken
        ? {
            live: 12_600_000,
            dead: 9_840_000,
            autovacuum: false,
            lastVacuum: ago(1440 * 41),
            lastAnalyze: ago(1440 * 41),
          }
        : logEntries.vacuum,
    },
    events,
  ];
  const schemas: Record<string, [string, string, number][]> = {
    sales: [
      ["order_lines", "orders", 131_000_000],
      ["refunds", "orders", 640_000],
      ["coupons", "daily", 2_100],
      ["carts", "orders", 3_900_000],
    ],
    billing: [
      ["invoices", "orders", 8_100_000],
      ["payments", "orders", 7_700_000],
      ["plans", "daily", 24],
      ["usage_daily", "daily", 2_400_000],
    ],
    auth: [
      ["sessions", "events", 5_300_000],
      ["api_keys", "accounts", 41_000],
      ["roles", "daily", 12],
    ],
    public: [
      ["notifications", "events", 18_900_000],
      ["feature_flags", "daily", 310],
    ],
  };
  const rest = Object.entries(schemas).flatMap(([schema, tables]) =>
    tables.map(([name, shape, rows]) =>
      table("app", schema, name, shape, rows),
    ),
  );
  const archive = ["2023", "2024", "2025"].flatMap((year) =>
    ["orders", "invoices", "events", "sessions"].map((name) =>
      table(
        "app",
        "archive",
        `${name}_${year}`,
        "orders",
        400_000 + name.length * 90_000,
      ),
    ),
  );
  return [
    ...marked,
    ...rest,
    ...archive,
    view("app", "sales", "revenue_by_plan", ["sales.orders", "auth.accounts"]),
    view("app", "billing", "open_invoices", [
      "billing.invoices",
      "auth.accounts",
    ]),
    view(
      "app",
      "sales",
      "revenue_daily",
      ["sales.orders", "auth.accounts"],
      true,
      41_000,
    ),
    {
      ...table("app", "public", "crm_contacts", "accounts", 0),
      kind: "foreign",
      rows: undefined,
      size: undefined,
      indexes: [],
      constraints: [],
      vacuum: undefined,
      definition:
        "CREATE FOREIGN TABLE public.crm_contacts (\n  id bigint,\n  email text\n) SERVER crm OPTIONS (table_name 'contacts');",
    },
    sequence("app", "sales", "orders_id_seq"),
    sequence("app", "billing", "invoice_number_seq"),
    routine("app", "public", "touch_updated_at", ""),
    routine("app", "audit", "record_change", ""),
  ];
}

export const items: Item[] = [
  ...app(),
  ...["customers", "orders", "events", "daily"].map((name) =>
    table(
      "analytics",
      "public",
      `stg_${name}`,
      name === "customers" ? "accounts" : name,
      900_000,
    ),
  ),
  table("billing_legacy", "public", "invoices_v1", "orders", 1_200_000),
];

export const itemByKey = new Map(items.map((item) => [item.key, item]));

/** A column-by-column `CREATE`, put together from the catalog. */
export function ddlOf(item: Item) {
  if (item.definition) return item.definition;
  const lines = [
    ...item.columns.map(
      (column) =>
        `    ${column.name} ${column.type}${column.nullable ? "" : " NOT NULL"}`,
    ),
    ...item.constraints.map(
      (constraint) =>
        `    CONSTRAINT ${constraint.name} ${constraint.definition}`,
    ),
  ];
  const partition =
    item.kind === "partitioned" ? "\nPARTITION BY RANGE (happened_at)" : "";
  return [
    `CREATE TABLE ${item.schema}.${item.name} (\n${lines.join(",\n")}\n)${partition};`,
    ...item.indexes
      .filter((index) => !index.primary)
      .map((index) => `${index.definition};`),
  ].join("\n\n");
}

export const deadShare = (item: Item) =>
  item.vacuum
    ? item.vacuum.dead / Math.max(1, item.vacuum.live + item.vacuum.dead)
    : 0;

/** What is wrong with an object, in a few words. */
export function problemsOf(item: Item) {
  return [
    ...item.indexes
      .filter((index) => !index.valid)
      .map((index) => ({
        label: "Invalid index",
        cause: `${index.name} is invalid. Queries do not use it, and writes may still maintain it.`,
        tab: "Indexes",
      })),
    ...(deadShare(item) > 0.2
      ? [
          {
            label: item.vacuum?.autovacuum
              ? "Needs vacuum"
              : "Autovacuum is off",
            cause: `${Math.round(deadShare(item) * 100)}% of its rows are dead.${item.vacuum?.autovacuum ? "" : " Autovacuum is turned off for this table."}`,
            tab: "Vacuum",
          },
        ]
      : []),
  ];
}
