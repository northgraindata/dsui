/*
 * Invented sessions and statements, shaped like `pg_stat_activity` with
 * `pg_blocking_pids`, and `pg_stat_statements`.
 */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { access, broken } from "./access";

export interface Session {
  pid: number;
  database: string;
  user: string;
  application: string;
  client: string;
  state: "active" | "idle in transaction" | "idle";
  /** `wait_event_type` and `wait_event`. */
  wait?: [type: string, event: string];
  blockedBy: number[];
  transactionStart?: Date;
  /** When the current or last statement started. */
  queryStart: Date;
  /** Hidden from a role that may not read other sessions. */
  query: string;
}

const session = (
  pid: number,
  application: string,
  user: string,
  state: Session["state"],
  minutes: number,
  query: string,
  extra: Partial<Session> = {},
): Session => ({
  pid,
  database: "app",
  user,
  application,
  client: `10.4.${pid % 7}.${(pid % 200) + 11}`,
  state,
  blockedBy: [],
  transactionStart: state === "idle" ? undefined : ago(minutes),
  queryStart: ago(minutes),
  query,
  ...extra,
});

const chain: Session[] = broken
  ? [
      session(
        4121,
        "checkout-api",
        "app_rw",
        "idle in transaction",
        14.2,
        "UPDATE sales.orders SET status = 'paid' WHERE id = $1",
        { wait: ["Client", "ClientRead"] },
      ),
      session(
        4188,
        "fulfilment-worker",
        "worker",
        "active",
        11.6,
        "UPDATE sales.orders SET status = 'shipped' WHERE id = 48211",
        { wait: ["Lock", "transactionid"], blockedBy: [4121] },
      ),
      session(
        4203,
        "migrate",
        "owner",
        "active",
        6.1,
        "ALTER TABLE sales.orders ADD COLUMN channel text",
        { wait: ["Lock", "relation"], blockedBy: [4188, 4121] },
      ),
      ...[4219, 4224, 4231, 4240].map((pid, at) =>
        session(
          pid,
          "web",
          "app_ro",
          "active",
          5.4 - at * 0.9,
          "SELECT * FROM sales.orders WHERE account_id = $1 ORDER BY created_at DESC LIMIT 20",
          { wait: ["Lock", "relation"], blockedBy: [4203] },
        ),
      ),
    ]
  : [];

export const sessions: Session[] = [
  ...chain,
  session(
    3902,
    "metabase",
    "bi_reader",
    "active",
    3.2,
    "SELECT a.plan, date_trunc('week', o.created_at) AS week, sum(o.amount)\nFROM sales.orders o JOIN auth.accounts a ON a.id = o.account_id\nGROUP BY 1, 2",
  ),
  session(
    3977,
    "dbt",
    "transformer",
    "active",
    1.1,
    "CREATE TABLE analytics.orders_enriched AS SELECT * FROM sales.orders JOIN auth.accounts ON accounts.id = orders.account_id",
    { wait: ["IO", "DataFileRead"] },
  ),
  session(
    4410,
    "web",
    "app_ro",
    "active",
    0.004,
    "SELECT * FROM auth.sessions WHERE id = $1",
  ),
  ...Array.from({ length: 34 }, (_, index) =>
    session(
      5000 + index * 7,
      ["web", "checkout-api", "jobs"][index % 3] ?? "web",
      index % 2 ? "app_ro" : "app_rw",
      "idle",
      0.2 + index * 0.6,
      "SELECT 1",
    ),
  ),
].map((item) =>
  // Without pg_read_all_stats the statement and state of others are hidden.
  access === "limited" ? { ...item, query: "", wait: undefined } : item,
);

export const sessionByPid = new Map(sessions.map((item) => [item.pid, item]));
export const blocked = sessions.filter((item) => item.blockedBy.length);
/** Sessions that block others and wait on no one. */
export const blockers = sessions.filter(
  (item) =>
    !item.blockedBy.length &&
    blocked.some((other) => other.blockedBy.includes(item.pid)),
);

/** Everyone waiting behind a session, directly or through another. */
export function waitingOn(pid: number): Session[] {
  const found = new Map<number, Session>();
  const walk = (of: number) => {
    for (const item of blocked)
      if (item.blockedBy.includes(of) && !found.has(item.pid)) {
        found.set(item.pid, item);
        walk(item.pid);
      }
  };
  walk(pid);
  return [...found.values()];
}

export interface Statement {
  id: string;
  query: string;
  calls: number;
  totalMs: number;
  rows: number;
  /** `shared_blks_hit` and `shared_blks_read`. */
  hit: number;
  read: number;
  /** `temp_blks_written`, in bytes. */
  temp: number;
}

const texts: [string, number, number, number][] = [
  [
    "SELECT * FROM sales.orders WHERE account_id = $1 ORDER BY created_at DESC LIMIT $2",
    8_412_000,
    4.1,
    20,
  ],
  ["SELECT * FROM auth.sessions WHERE id = $1", 41_900_000, 0.21, 1],
  [
    "INSERT INTO public.events (id, account_id, event, device, payload) VALUES ($1, $2, $3, $4, $5)",
    19_300_000,
    0.6,
    1,
  ],
  ["UPDATE sales.orders SET status = $1 WHERE id = $2", 2_150_000, 3.8, 1],
  [
    "SELECT a.plan, date_trunc($1, o.created_at) AS week, sum(o.amount) FROM sales.orders o JOIN auth.accounts a ON a.id = o.account_id GROUP BY $2, $3",
    4_100,
    8_420,
    640,
  ],
  [
    "SELECT count(*) FROM public.events WHERE payload->>$1 = $2",
    12_800,
    2_960,
    1,
  ],
  [
    "SELECT * FROM billing.invoices WHERE account_id = $1 AND status <> $2",
    690_000,
    12.4,
    8,
  ],
  [
    "SELECT * FROM sales.order_lines WHERE order_id = ANY($1)",
    5_900_000,
    1.9,
    14,
  ],
  [
    "REFRESH MATERIALIZED VIEW CONCURRENTLY sales.revenue_daily",
    288,
    21_300,
    0,
  ],
  [
    "SELECT o.*, a.email FROM sales.orders o JOIN auth.accounts a ON a.id = o.account_id ORDER BY o.amount DESC, o.id LIMIT $1",
    940,
    4_870,
    100,
  ],
  ["DELETE FROM auth.sessions WHERE expires_at < now()", 8_640, 188, 612],
  ["SELECT * FROM public.feature_flags", 30_200_000, 0.04, 310],
];

export const statements: Statement[] = texts.map(
  ([query, calls, mean, rows]) => {
    const next = seeded(query);
    const blocks = Math.round(calls * Math.max(2, mean * 4));
    const poor = mean > 1_000;
    const read = Math.round(
      blocks * (poor ? 0.2 + next() * 0.5 : next() * 0.01),
    );
    return {
      id: String(Math.floor(next() * 9e15 + 1e15)),
      query,
      calls,
      totalMs: calls * mean,
      rows: calls * rows,
      hit: blocks - read,
      read,
      temp: query.includes("ORDER BY o.amount")
        ? 38 * 1024 ** 3
        : poor
          ? Math.round(next() * 6) * 1024 ** 3
          : 0,
    };
  },
);

export const statementById = new Map(statements.map((item) => [item.id, item]));
/** `stats_reset`: what every total counts from. */
export const statsSince = ago(1440 * 9 + 312);
