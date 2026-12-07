/* Invented objects, shaped like `INFORMATION_SCHEMA.TABLES` and `COLUMNS`. */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";
import { dynamicTables, failedLoads, stageFiles } from "./pipeline-data";

export type Kind =
  | "table"
  | "view"
  | "materialized"
  | "dynamic"
  | "external"
  | "stage"
  | "stream"
  | "fileformat"
  | "sequence"
  | "function"
  | "procedure";

/** The kinds that have columns and rows. */
export const columnar = new Set<Kind>([
  "table",
  "view",
  "materialized",
  "dynamic",
  "external",
]);

export interface Item {
  key: string;
  database: string;
  schema: string;
  name: string;
  kind: Kind;
  rows?: number;
  bytes?: number;
  clustering?: string;
  retention: number;
  owner: string;
  altered: Date;
  columns: { name: string; type: string; badges: string[] }[];
  /** What a kind without columns says about itself. */
  facts?: [label: string, value: string][];
  definition?: string;
  /** `SHOW STREAMS`: a stale stream can no longer give its changes. */
  stale?: boolean;
}

export const databases = ["ANALYTICS", "RAW", "SANDBOX"];
export const MAIN = "ANALYTICS";

const shapes: Record<string, [string, string][]> = {
  orders: [
    ["ORDER_ID", "NUMBER(38,0)"],
    ["CUSTOMER_ID", "NUMBER(38,0)"],
    ["ORDER_DATE", "DATE"],
    ["STATUS", "VARCHAR"],
    ["TOTAL_PRICE", "NUMBER(12,2)"],
    ["LOADED_AT", "TIMESTAMP_NTZ"],
  ],
  customers: [
    ["CUSTOMER_ID", "NUMBER(38,0)"],
    ["EMAIL", "VARCHAR"],
    ["SEGMENT", "VARCHAR"],
    ["COUNTRY", "VARCHAR(2)"],
    ["CREATED_AT", "TIMESTAMP_NTZ"],
  ],
  events: [
    ["EVENT_ID", "VARCHAR"],
    ["EVENT", "VARCHAR"],
    ["USER_ID", "NUMBER(38,0)"],
    ["HAPPENED_AT", "TIMESTAMP_TZ"],
    ["PAYLOAD", "VARIANT"],
  ],
  daily: [
    ["DAY", "DATE"],
    ["SEGMENT", "VARCHAR"],
    ["ORDERS", "NUMBER(18,0)"],
    ["REVENUE", "NUMBER(18,2)"],
  ],
};

function make(
  database: string,
  schema: string,
  name: string,
  shape: string,
  rows: number,
  kind: Kind = "table",
  clustering?: string,
): Item {
  const next = seeded(`${database}.${schema}.${name}`);
  const stored =
    kind === "table" || kind === "dynamic" || kind === "materialized";
  return {
    key: `${database}.${schema}.${name}`,
    database,
    schema,
    name,
    kind,
    rows: stored ? rows : undefined,
    bytes: stored ? Math.round(rows * (30 + next() * 60)) : undefined,
    clustering,
    retention: schema === "SANDBOX" ? 1 : 7,
    owner: database === "RAW" ? "LOADER" : "TRANSFORMER",
    altered: ago(next() * 6_000 + 5),
    columns: (shapes[shape] ?? []).map(([column, type], at) => ({
      name: column,
      type,
      badges: at === 0 && shape !== "daily" ? ["Primary key"] : [],
    })),
  };
}

const feeds: [string, string, number][] = [
  ["ORDERS", "orders", 48_000_000],
  ["CUSTOMERS", "customers", 2_100_000],
  ["EVENTS", "events", 1_400_000_000],
  ["REFUNDS", "orders", 900_000],
];

export const items: Item[] = [
  make(
    "ANALYTICS",
    "MARTS",
    "FCT_ORDERS",
    "orders",
    612_000_000,
    "table",
    "LINEAR(ORDER_DATE)",
  ),
  make("ANALYTICS", "MARTS", "DIM_CUSTOMERS", "customers", 2_100_000),
  make("ANALYTICS", "MARTS", "DT_REVENUE_DAILY", "daily", 84_000, "dynamic"),
  make(
    "ANALYTICS",
    "MARTS",
    "DT_CUSTOMER_LTV",
    "customers",
    2_100_000,
    "dynamic",
  ),
  make(
    "ANALYTICS",
    "STAGING",
    "DT_ORDERS_ENRICHED",
    "orders",
    610_000_000,
    "dynamic",
  ),
  make("ANALYTICS", "MARTS", "REVENUE_LAST_30_DAYS", "daily", 0, "view"),
  make(
    "ANALYTICS",
    "MARTS",
    "MV_ORDERS_BY_DAY",
    "daily",
    2_900,
    "materialized",
  ),
  ...["FINANCE", "MARKETING", "PRODUCT", "SUPPORT"].flatMap((team) =>
    ["DAILY", "WEEKLY", "MONTHLY"].map((grain) =>
      make(
        "ANALYTICS",
        team,
        `${team}_SUMMARY_${grain}`,
        "daily",
        1_000 + team.length * grain.length * 900,
      ),
    ),
  ),
  ...["CUSTOMERS", "ORDERS", "EVENTS"].map((name) =>
    make("ANALYTICS", "STAGING", `STG_${name}`, name.toLowerCase(), 0, "view"),
  ),
  ...["SHOPIFY", "STRIPE", "HUBSPOT", "SEGMENT", "ZENDESK"].flatMap((source) =>
    feeds.map(([name, shape, rows]) =>
      make(
        "RAW",
        source,
        name,
        shape,
        Math.round(rows * (0.05 + seeded(source + name)() * 0.5)),
      ),
    ),
  ),
  make("RAW", "SHOPIFY", "LANDING_FILES", "events", 0, "external"),
  make("SANDBOX", "ANNA", "ORDERS_EXPERIMENT", "orders", 4_200_000),
];

/** Objects that hold no rows of their own. */
function object(
  key: string,
  kind: Kind,
  facts: [string, string][],
  definition: string,
  extra: Partial<Item> = {},
): Item {
  const [database = "", schema = "", name = ""] = key.split(".");
  return {
    key,
    database,
    schema,
    name,
    kind,
    retention: 0,
    owner: database === "RAW" ? "LOADER" : "TRANSFORMER",
    altered: ago(seeded(key)() * 40_000 + 90),
    columns: [],
    facts,
    definition,
    ...extra,
  };
}

const others: Item[] = [
  ...[
    ...new Set(
      stageFiles.map((file) => file.path.slice(1).split("/")[0] as string),
    ),
  ].map((key) =>
    object(
      key,
      "stage",
      [["Type", "Internal"]],
      `CREATE OR REPLACE STAGE ${key};`,
    ),
  ),
  ...(
    [
      ["ANALYTICS.STAGING.ORDERS_STREAM", "RAW.SHOPIFY.ORDERS", broken],
      ["ANALYTICS.STAGING.CUSTOMERS_STREAM", "RAW.SHOPIFY.CUSTOMERS", false],
    ] as const
  ).map(([key, source, stale]) =>
    object(
      key,
      "stream",
      [
        ["Source table", source],
        ["Stale", stale ? "Yes" : "No"],
        [
          stale ? "Stale since" : "Becomes stale",
          stale ? "25 Nov 03:00" : "9 Dec 14:00",
        ],
      ],
      `CREATE OR REPLACE STREAM ${key} ON TABLE ${source};`,
      { stale },
    ),
  ),
  object(
    "RAW.SHOPIFY.JSON_FORMAT",
    "fileformat",
    [["Type", "JSON"]],
    "CREATE OR REPLACE FILE FORMAT RAW.SHOPIFY.JSON_FORMAT\n  TYPE = JSON;",
  ),
  object(
    "ANALYTICS.MARTS.INVOICE_SEQ",
    "sequence",
    [["Increment", "1"]],
    "CREATE OR REPLACE SEQUENCE ANALYTICS.MARTS.INVOICE_SEQ START = 1 INCREMENT = 1;",
  ),
  object(
    "ANALYTICS.MARTS.TO_EUR",
    "function",
    [
      ["Language", "SQL"],
      ["Returns", "NUMBER(18,2)"],
    ],
    "CREATE OR REPLACE FUNCTION ANALYTICS.MARTS.TO_EUR(AMOUNT NUMBER, RATE NUMBER)\n  RETURNS NUMBER(18,2)\nAS $$ AMOUNT * RATE $$;",
  ),
  object(
    "ANALYTICS.MARTS.REFRESH_REVENUE_TASK_PROC",
    "procedure",
    [
      ["Language", "SQL"],
      ["Returns", "VARCHAR"],
    ],
    "CREATE OR REPLACE PROCEDURE ANALYTICS.MARTS.REFRESH_REVENUE_TASK_PROC()\n  RETURNS VARCHAR\n  LANGUAGE SQL\nAS $$ BEGIN RETURN 'ok'; END $$;",
  ),
];

items.push(...others);

export const itemByKey = new Map(items.map((item) => [item.key, item]));

export const refreshesOf = (item: Item) =>
  dynamicTables.find((table) => table.key === item.key);

export const problemOf = (item: Item) => {
  const refresh = refreshesOf(item)?.error;
  if (refresh) return { label: "Refresh failing", cause: refresh };
  const load = failedLoads.find((entry) => entry.table === item.key);
  if (load?.error) return { label: "Load failing", cause: load.error };
  return item.stale
    ? {
        label: "Stream is stale",
        cause:
          "It was not read before its source stopped keeping the changes. Recreate the stream to read changes again.",
      }
    : undefined;
};

export function ddlOf(item: Item) {
  if (item.definition) return item.definition;
  const columns = item.columns.map((c) => `  ${c.name} ${c.type}`).join(",\n");
  if (item.kind === "view" || item.kind === "materialized")
    return `CREATE OR REPLACE ${item.kind === "view" ? "" : "MATERIALIZED "}VIEW ${item.key} AS\nSELECT ${item.columns.map((c) => c.name).join(", ")}\nFROM ANALYTICS.MARTS.FCT_ORDERS;`;
  if (item.kind === "dynamic")
    return `CREATE OR REPLACE DYNAMIC TABLE ${item.key}\n  TARGET_LAG = '10 minutes'\n  WAREHOUSE = TRANSFORM_WH\nAS\nSELECT ${item.columns.map((c) => c.name).join(", ")}\nFROM ANALYTICS.STAGING.STG_ORDERS;`;
  return `CREATE OR REPLACE TABLE ${item.key} (\n${columns}\n)${item.clustering ? `\nCLUSTER BY ${item.clustering}` : ""};`;
}
