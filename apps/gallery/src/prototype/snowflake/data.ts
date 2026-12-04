/*
 * Invented account data, shaped like `SHOW WAREHOUSES`,
 * `WAREHOUSE_LOAD_HISTORY`, `QUERY_HISTORY`, `SHOW PARAMETERS` and the
 * `ACCOUNT_USAGE` metering and storage views.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";

const GiB = 1024 ** 3;

export const sizes = [
  "X-Small",
  "Small",
  "Medium",
  "Large",
  "X-Large",
  "2X-Large",
  "3X-Large",
  "4X-Large",
  "5X-Large",
  "6X-Large",
] as const;

export interface Warehouse {
  name: string;
  size: (typeof sizes)[number];
  state: "STARTED" | "SUSPENDED" | "RESUMING";
  running: number;
  queued: number;
  clusters: [min: number, max: number];
  autoSuspend: number;
  autoResume: boolean;
  owner: string;
  credits30d: number;
}

/** What runs and waits is counted from the queries themselves, further down. */
const wh = (
  name: string,
  size: Warehouse["size"],
  state: Warehouse["state"],
  max: number,
  autoSuspend: number,
  credits30d: number,
): Warehouse => ({
  name,
  size,
  state,
  running: 0,
  queued: 0,
  clusters: [1, max],
  autoSuspend,
  autoResume: true,
  owner: "SYSADMIN",
  credits30d,
});

export const warehouses: Warehouse[] = [
  wh("TRANSFORM_WH", "Large", "STARTED", 1, 300, 2_841),
  wh("BI_WH", "Medium", "STARTED", 3, 600, 1_924),
  wh("INGEST_WH", "Small", "STARTED", 1, 60, 611),
  wh("DATA_SCIENCE_WH", "X-Large", "STARTED", 1, 120, 1_208),
  wh("DEV_WH", "X-Small", "SUSPENDED", 1, 60, 74),
  wh("REPORTING_WH", "Small", "STARTED", 2, 0, 902),
];

export const warehouseByName = new Map(warehouses.map((w) => [w.name, w]));

export const loadOf = (warehouse: Warehouse) =>
  Array.from({ length: 48 }, (_, index) => {
    const next = seeded(`${warehouse.name}:${index}`);
    const busy = warehouse.state === "SUSPENDED" ? 0.1 : 1;
    return {
      at: ago((47 - index) * 30),
      running: busy * (0.5 + next() * 5),
      queued: warehouse.queued && index > 40 ? 4 + next() * 20 : next() * 0.1,
    };
  });

export interface Query {
  id: string;
  sql: string;
  user: string;
  warehouse: string;
  status: "SUCCESS" | "FAIL" | "RUNNING" | "QUEUED";
  at: Date;
  ms: number;
  queuedMs: number;
  bytes: number;
  rows: number;
  partitions: [scanned: number, total: number];
  cache: number;
  spilledLocal: number;
  spilledRemote: number;
  error?: { code: string; message: string };
}

const texts: [string, string, string, number, number, [number, number]][] = [
  [
    "SELECT DATE_TRUNC('month', o.ORDER_DATE) AS month, COUNT(*) AS orders, SUM(o.TOTAL_PRICE) AS revenue\nFROM ANALYTICS.MARTS.FCT_ORDERS o\nWHERE YEAR(o.ORDER_DATE) = 2026\nGROUP BY 1\nORDER BY 1",
    "METABASE",
    "BI_WH",
    5_000,
    775 * 1024 ** 2,
    [491, 3_242],
  ],
  [
    "MERGE INTO ANALYTICS.MARTS.FCT_ORDERS t USING ANALYTICS.STAGING.STG_ORDERS s ON t.ORDER_ID = s.ORDER_ID\nWHEN MATCHED THEN UPDATE SET t.STATUS = s.STATUS",
    "DBT_PROD",
    "TRANSFORM_WH",
    94_000,
    41 * GiB,
    [3_242, 3_242],
  ],
  [
    "SELECT c.SEGMENT, SUM(o.TOTAL_PRICE)\nFROM ANALYTICS.MARTS.FCT_ORDERS o\nJOIN ANALYTICS.MARTS.DIM_CUSTOMERS c ON c.CUSTOMER_ID = o.CUSTOMER_ID\nGROUP BY c.SEGMENT\nORDER BY 2 DESC",
    "ANNA.K",
    "BI_WH",
    18_400,
    12 * GiB,
    [2_904, 3_242],
  ],
  [
    "SELECT * FROM RAW.SEGMENT.EVENTS WHERE PAYLOAD:campaign::string = 'black_friday'",
    "MAREK.W",
    "DATA_SCIENCE_WH",
    212_000,
    318 * GiB,
    [18_204, 18_204],
  ],
  [
    "COPY INTO RAW.SHOPIFY.ORDERS FROM @RAW.SHOPIFY.LANDING FILE_FORMAT = (TYPE = JSON)",
    "FIVETRAN",
    "INGEST_WH",
    8_200,
    96 * 1024 ** 2,
    [0, 0],
  ],
  [
    "SELECT COUNT(*) FROM ANALYTICS.MARTS.DIM_CUSTOMERS",
    "LOOKER",
    "REPORTING_WH",
    140,
    0,
    [0, 12],
  ],
];

const failures: [string, string, string, string, string][] = [
  [
    "SELECT GROSS_AMOUNT FROM ANALYTICS.MARTS.FCT_ORDERS",
    "ANNA.K",
    "BI_WH",
    "000904",
    "SQL compilation error: error line 1 at position 7\ninvalid identifier 'GROSS_AMOUNT'",
  ],
  [
    "INSERT INTO ANALYTICS.MARTS.DIM_CUSTOMERS SELECT * FROM ANALYTICS.STAGING.STG_CUSTOMERS",
    "DBT_PROD",
    "TRANSFORM_WH",
    "100038",
    "Numeric value 'n/a' is not recognized",
  ],
  [
    "SELECT * FROM RAW.SEGMENT.EVENTS ORDER BY PAYLOAD",
    "MAREK.W",
    "DATA_SCIENCE_WH",
    "000630",
    "Statement reached its statement or warehouse timeout of 3,600 second(s) and was canceled.",
  ],
];

const queryId = (text: string) => {
  const next = seeded(text);
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(next() * 16).toString(16)).join(
      "",
    );
  return `01b${hex(5)}-0000-${hex(4)}-0000-${hex(12)}`;
};

const history: Query[] = Array.from({ length: 160 }, (_, index): Query => {
  const next = seeded(`q:${index}`);
  const [sql, user, warehouse, ms, bytes, partitions] = texts[
    index % texts.length
  ] ?? ["", "", "", 0, 0, [0, 0] as [number, number]];
  const scale = 0.7 + next() * 0.7;
  const spills = user === "MAREK.W";
  return {
    id: queryId(`ok:${index}`),
    sql,
    user,
    warehouse,
    status: "SUCCESS",
    at: ago(index * 4.3 + next() * 3 + 2),
    ms: Math.round(ms * scale),
    queuedMs:
      warehouse === "BI_WH" && broken && index < 30
        ? Math.round(next() * 40_000)
        : 0,
    bytes: Math.round(bytes * scale),
    rows: Math.round(10 + next() * 5_000),
    partitions,
    cache: next() * 0.6,
    spilledLocal: spills ? 14 * GiB : 0,
    spilledRemote: spills ? 2.1 * GiB : 0,
  };
});

const now: Query[] = (
  [
    [1, "RUNNING", 3.4],
    [3, "RUNNING", 1.2],
    [0, "RUNNING", 0.1],
    [4, "RUNNING", 0.05],
    // Dashboards and people waiting for the same warehouse.
    ...Array.from(
      { length: broken ? 23 : 0 },
      (_, at) => [at % 4 ? 0 : 2, "QUEUED", 0.2 + at * 0.04] as const,
    ),
  ] as const
).map(([at, status, minutes], index) => {
  const [sql, user, warehouse, , , partitions] = texts[at] ?? [
    "",
    "",
    "",
    0,
    0,
    [0, 0] as [number, number],
  ];
  return {
    id: queryId(`now:${index}`),
    sql,
    user,
    warehouse,
    status,
    at: ago(minutes),
    ms: Math.round(minutes * 60_000),
    queuedMs: status === "QUEUED" ? Math.round(minutes * 60_000) : 0,
    bytes: 0,
    rows: 0,
    partitions,
    cache: 0,
    spilledLocal: 0,
    spilledRemote: 0,
  };
});

const failed: Query[] = broken
  ? failures.map(([sql, user, warehouse, code, message], index) => ({
      id: queryId(`bad:${index}`),
      sql,
      user,
      warehouse,
      status: "FAIL",
      at: ago(6 + index * 41),
      ms: index === 2 ? 3_600_000 : 340,
      queuedMs: 0,
      bytes: 0,
      rows: 0,
      partitions: [0, 0],
      cache: 0,
      spilledLocal: 0,
      spilledRemote: 0,
      error: { code, message },
    }))
  : [];

for (const warehouse of warehouses) {
  const own = now.filter((query) => query.warehouse === warehouse.name);
  warehouse.running = own.filter((query) => query.status === "RUNNING").length;
  warehouse.queued = own.filter((query) => query.status === "QUEUED").length;
}

export const queries = [...now, ...failed, ...history].sort(
  (a, b) => Number(b.at) - Number(a.at),
);
export const queryById = new Map(queries.map((q) => [q.id, q]));

export const credits = Array.from({ length: 30 }, (_, index) => {
  const next = seeded(`credits:${index}`);
  const day = ago((29 - index) * 1440);
  const weekend = [0, 6].includes(day.getDay());
  return { day, compute: (weekend ? 90 : 240) + next() * 70 };
});

export const storage = [
  { database: "RAW", bytes: 18.4 * 1024 * GiB, failsafe: 2.1 * 1024 * GiB },
  { database: "ANALYTICS", bytes: 6.2 * 1024 * GiB, failsafe: 410 * GiB },
  { database: "SANDBOX", bytes: 1.9 * 1024 * GiB, failsafe: 380 * GiB },
];

export const parameters = (
  [
    [
      "STATEMENT_TIMEOUT_IN_SECONDS",
      "3600",
      "172800",
      "ACCOUNT",
      "Timeout in seconds for statements: statements are canceled if they run for longer.",
    ],
    [
      "STATEMENT_QUEUED_TIMEOUT_IN_SECONDS",
      "0",
      "0",
      "",
      "Timeout in seconds for queued statements.",
    ],
    [
      "TIMEZONE",
      "Europe/Warsaw",
      "America/Los_Angeles",
      "ACCOUNT",
      "Time zone used for the session.",
    ],
    [
      "AUTOCOMMIT",
      "true",
      "true",
      "",
      "Whether autocommit is enabled for the session.",
    ],
    [
      "USE_CACHED_RESULT",
      "true",
      "true",
      "",
      "Whether persisted query results are reused.",
    ],
    ["QUERY_TAG", "dsui", "", "SESSION", "String used to tag statements."],
    [
      "MAX_CONCURRENCY_LEVEL",
      "8",
      "8",
      "",
      "Statements a warehouse cluster runs at once.",
    ],
    [
      "DATA_RETENTION_TIME_IN_DAYS",
      "7",
      "1",
      "ACCOUNT",
      "Days that Time Travel keeps changed and dropped data.",
    ],
  ] as [string, string, string, string, string][]
).map(([name, value, standard, level, description]) => ({
  name,
  value,
  standard,
  description,
  kind: level || "Default",
  changed: value !== standard,
}));
