/*
 * Invented queries. DuckDB keeps no query history, so DSUI's own record is the
 * history: statement, status, duration, rows, start and error. A Quack server
 * also has `quack_active_connections()` and, when its Quack log is on, the
 * statements of every client. Error texts follow DuckDB 1.5.5.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken, connection } from "./access";
import { MAIN } from "./catalog-data";

export interface Run {
  id: string;
  sql: string;
  at: Date;
  ms: number;
  rows: number;
  error?: { kind: string; message: string };
}

const scratch = connection === "memory";

const succeeded: [sql: string, ms: number, rows: number][] = scratch
  ? [
      [
        "SELECT * FROM read_csv('/data/exports/orders-2026-11.csv') LIMIT 100",
        212,
        100,
      ],
      ["SELECT status, count(*) FROM orders_import GROUP BY ALL", 18, 5],
      ["SUMMARIZE orders_import", 96, 8],
      ["SELECT * FROM orders_by_day ORDER BY day DESC LIMIT 30", 24, 30],
    ]
  : [
      [
        "SELECT country, sum(amount) AS revenue\nFROM marts.fct_orders\nWHERE ordered_at >= current_date - INTERVAL 30 DAY\nGROUP BY ALL\nORDER BY revenue DESC",
        184,
        41,
      ],
      [
        "SELECT c.plan, count(*) AS orders, avg(o.amount)\nFROM marts.fct_orders o\nJOIN marts.dim_customers c USING (customer_id)\nGROUP BY ALL",
        1_420,
        4,
      ],
      [
        "SELECT * FROM marts.revenue_daily ORDER BY day DESC LIMIT 100",
        12,
        100,
      ],
      [
        "SELECT event, count(*) FROM marts.fct_events GROUP BY ALL ORDER BY 2 DESC",
        2_960,
        5,
      ],
      [
        "COPY (SELECT * FROM marts.revenue_daily) TO '/data/exports/revenue.parquet'",
        640,
        41_000,
      ],
      [
        "SELECT url, count(*) AS views\nFROM marts.fct_events\nWHERE properties LIKE '%black_friday%'\nGROUP BY url\nORDER BY views DESC\nLIMIT 50",
        18_400,
        50,
      ],
      ["SELECT count(DISTINCT customer_id) FROM raw.segment_events", 890, 1],
      ["SELECT * FROM staging.stg_stripe__refunds LIMIT 100", 44, 100],
    ];

const failed: [sql: string, ms: number, kind: string, message: string][] =
  scratch
    ? [
        [
          "SELECT * FROM read_csv('/data/exports/orders-2026-10.csv')",
          6,
          "IO Error",
          "No files found that match the pattern \"/data/exports/orders-2026-10.csv\"\n\nLINE 1: SELECT * FROM read_csv('/data/exports/orders-2026-10.csv')\n                      ^",
        ],
        [
          "SELECT amount::INTEGER FROM orders_import",
          11,
          "Conversion Error",
          "Could not convert string 'n/a' to INT32\n\nLINE 1: SELECT amount::INTEGER FROM orders_import\n                    ^",
        ],
      ]
    : [
        [
          "SELECT customer_id, string_agg(url, ',')\nFROM marts.fct_events\nGROUP BY customer_id",
          134_000,
          "Out of Memory Error",
          "failed to pin block of size 256.0 KiB (12.7 GiB/12.7 GiB used)\n\nPossible solutions:\n* Reducing the number of threads (SET threads=X)\n* Disabling insertion-order preservation (SET preserve_insertion_order=false)\n* Increasing the memory limit (SET memory_limit='...GB')",
        ],
        [
          "INSERT INTO marts.dim_customers\nSELECT * FROM staging.stg_hubspot__customers",
          2_100,
          "Constraint Error",
          'PRIMARY KEY or UNIQUE constraint violation: duplicate key "48211"',
        ],
        [
          "SELECT * FROM marts.fct_order_lines LIMIT 10",
          4,
          "Catalog Error",
          'Table with name fct_order_lines does not exist!\nDid you mean "fct_orders"?\n\nLINE 1: SELECT * FROM marts.fct_order_lines LIMIT 10\n                      ^',
        ],
        [
          "SELECT gross_amount FROM marts.fct_orders",
          3,
          "Binder Error",
          'Referenced column "gross_amount" not found in FROM clause!\nCandidate bindings: "amount"',
        ],
      ];

const id = (text: string) => {
  const next = seeded(text);
  return Array.from({ length: 12 }, () =>
    Math.floor(next() * 16).toString(16),
  ).join("");
};

export const history: Run[] = [
  ...Array.from({ length: scratch ? 14 : 180 }, (_, index): Run => {
    const next = seeded(`run:${index}`);
    const [sql, ms, rows] = succeeded[index % succeeded.length] ?? ["", 0, 0];
    return {
      id: id(`ok:${index}`),
      sql,
      rows,
      ms: Math.max(1, Math.round(ms * (0.7 + next() * 0.7))),
      at: ago(index * 7 + next() * 4 + 1),
    };
  }),
  ...(broken
    ? failed.flatMap(([sql, ms, kind, message], at) =>
        // The first one was tried again and again.
        Array.from({ length: at === 0 && !scratch ? 3 : 1 }, (_, again) => ({
          id: id(`bad:${at}:${again}`),
          sql,
          ms,
          rows: 0,
          at: ago(3 + at * 17 + again * 4),
          error: { kind, message },
        })),
      )
    : []),
].sort((a, b) => Number(b.at) - Number(a.at));

export const runById = new Map(history.map((run) => [run.id, run]));

export interface Session {
  connectionId: string;
  sql: string;
  state: string;
  startedAt: Date;
}

export const sessions: Session[] =
  connection !== "quack"
    ? []
    : [
        {
          connectionId: id("c1"),
          state: "active",
          startedAt: ago(3.4),
          sql: `SELECT event, device, count(*) FROM ${MAIN}.marts.fct_events GROUP BY ALL`,
        },
        {
          connectionId: id("c2"),
          state: "active",
          startedAt: ago(0.7),
          sql: "CREATE OR REPLACE TABLE marts.revenue_daily AS SELECT * FROM staging.stg_shopify__orders",
        },
        {
          connectionId: id("c3"),
          state: "active",
          startedAt: ago(0.1),
          sql: "SELECT * FROM marts.dim_customers WHERE customer_id = 48211",
        },
      ];

/** What the server's Quack log records: who sent what, and when. */
export const serverLog = Array.from({ length: 90 }, (_, index) => {
  const next = seeded(`log:${index}`);
  return {
    key: `log-${index}`,
    at: ago(index * 1.7 + next()),
    connectionId: id(`c${1 + Math.floor(next() * 6)}`),
    sql: succeeded[Math.floor(next() * succeeded.length)]?.[0] ?? "",
  };
});
