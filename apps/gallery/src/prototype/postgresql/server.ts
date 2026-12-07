/*
 * Invented server facts, shaped like `pg_stat_replication`,
 * `pg_replication_slots`, `pg_stat_archiver`, `pg_stat_progress_*`,
 * `pg_database`, `pg_roles`, `pg_available_extensions` and `pg_settings`.
 */
import { ago } from "../shared/time";
import { broken } from "./access";

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

export const server = {
  version: "16.6",
  maxConnections: 200,
  connections: broken ? 176 : 61,
  cacheHit: broken ? 0.964 : 0.995,
};

export const replicas = [
  {
    name: "pg-replica-1",
    client: "10.4.1.12",
    state: "streaming",
    sync: "sync",
    behind: 0.4 * MiB,
    replayMs: 12,
  },
  {
    name: "pg-replica-2",
    client: "10.4.1.13",
    state: broken ? "catchup" : "streaming",
    sync: "async",
    behind: broken ? 6.2 * GiB : 1.1 * MiB,
    replayMs: broken ? 742_000 : 31,
  },
];

export const slots = [
  {
    name: "pg_replica_1",
    type: "physical",
    active: true,
    retained: 0.4 * MiB,
    status: "reserved",
  },
  {
    name: "pg_replica_2",
    type: "physical",
    active: true,
    retained: broken ? 6.2 * GiB : 1.1 * MiB,
    status: "reserved",
  },
  {
    name: "debezium_orders",
    type: "logical",
    active: !broken,
    retained: broken ? 41.7 * GiB : 18 * MiB,
    status: broken ? "extended" : "reserved",
  },
];

export const archiver = {
  archived: 48_211,
  lastArchived: broken ? ago(214) : ago(2),
  failed: broken ? 1_284 : 0,
  lastFailedWal: broken ? "000000010000002A00000071" : undefined,
  lastFailed: broken ? ago(0.6) : undefined,
};

export const progress = [
  {
    id: "p1",
    kind: "Autovacuum",
    table: "app.public.events_2026_11",
    phase: "scanning heap",
    done: 0.62,
    since: ago(23),
  },
  {
    id: "p2",
    kind: "Create index",
    table: "app.billing.payments",
    phase: "building index: loading tuples in tree",
    done: 0.31,
    since: ago(6),
  },
  {
    id: "p3",
    kind: "Analyze",
    table: "app.sales.order_lines",
    phase: "acquiring sample rows",
    done: 0.88,
    since: ago(1),
  },
];

export const databaseSizes = [
  {
    name: "app",
    owner: "owner",
    size: 412 * GiB,
    connections: broken ? 168 : 55,
    encoding: "UTF8",
  },
  {
    name: "analytics",
    owner: "transformer",
    size: 96 * GiB,
    connections: 6,
    encoding: "UTF8",
  },
  {
    name: "billing_legacy",
    owner: "owner",
    size: 4.2 * GiB,
    connections: 0,
    encoding: "UTF8",
  },
];

export const disks = { wal: broken ? 58 * GiB : 3.1 * GiB };

export const roles = [
  {
    name: "postgres",
    login: true,
    attributes: ["Superuser", "Create role", "Create database", "Replication"],
    member: [] as string[],
    limit: -1,
  },
  {
    name: "owner",
    login: true,
    attributes: ["Create database"],
    member: [],
    limit: -1,
  },
  {
    name: "app_rw",
    login: true,
    attributes: [],
    member: ["app_write"],
    limit: 120,
  },
  {
    name: "app_ro",
    login: true,
    attributes: [],
    member: ["app_read"],
    limit: 80,
  },
  { name: "app_read", login: false, attributes: [], member: [], limit: -1 },
  {
    name: "app_write",
    login: false,
    attributes: [],
    member: ["app_read"],
    limit: -1,
  },
  {
    name: "worker",
    login: true,
    attributes: [],
    member: ["app_write"],
    limit: 20,
  },
  {
    name: "bi_reader",
    login: true,
    attributes: [],
    member: ["app_read"],
    limit: 10,
  },
  {
    name: "transformer",
    login: true,
    attributes: [],
    member: ["app_read"],
    limit: -1,
  },
  {
    name: "dsui",
    login: true,
    attributes: [],
    member: ["pg_monitor", "app_read"],
    limit: 5,
  },
  {
    name: "replicator",
    login: true,
    attributes: ["Replication"],
    member: [],
    limit: -1,
  },
];

export const extensions = (
  [
    [
      "pg_stat_statements",
      "1.10",
      "track planning and execution statistics of all SQL statements executed",
    ],
    ["plpgsql", "1.0", "PL/pgSQL procedural language"],
    ["pgcrypto", "1.3", "cryptographic functions"],
    [
      "pg_trgm",
      "1.6",
      "text similarity measurement and index searching based on trigrams",
    ],
    ["uuid-ossp", "1.1", "generate universally unique identifiers (UUIDs)"],
    ["btree_gin", "", "support for indexing common datatypes in GIN"],
    ["btree_gist", "", "support for indexing common datatypes in GiST"],
    ["citext", "", "data type for case-insensitive character strings"],
    ["hstore", "", "data type for storing sets of (key, value) pairs"],
    ["ltree", "", "data type for hierarchical tree-like structures"],
    [
      "postgres_fdw",
      "1.1",
      "foreign-data wrapper for remote PostgreSQL servers",
    ],
    ["file_fdw", "", "foreign-data wrapper for flat file access"],
    [
      "tablefunc",
      "",
      "functions that manipulate whole tables, including crosstab",
    ],
    ["unaccent", "", "text search dictionary that removes accents"],
    ["amcheck", "", "functions for verifying relation integrity"],
    [
      "pageinspect",
      "",
      "inspect the contents of database pages at a low level",
    ],
    ["pgstattuple", "", "show tuple-level statistics"],
    ["auto_explain", "", "log execution plans of slow statements"],
  ] as [string, string, string][]
).map(([name, installed, description]) => ({ name, installed, description }));

export const settings = (
  [
    [
      "max_connections",
      "200",
      "100",
      "Connections",
      "Sets the maximum number of concurrent connections.",
      "",
    ],
    [
      "shared_buffers",
      "16GB",
      "128MB",
      "Memory",
      "Sets the number of shared memory buffers used by the server.",
      "",
    ],
    [
      "work_mem",
      "16MB",
      "4MB",
      "Memory",
      "Sets the maximum memory to be used for query workspaces.",
      "",
    ],
    [
      "maintenance_work_mem",
      "1GB",
      "64MB",
      "Memory",
      "Sets the maximum memory to be used for maintenance operations.",
      "",
    ],
    [
      "max_wal_size",
      "8GB",
      "1GB",
      "Write-ahead log",
      "Sets the WAL size that triggers a checkpoint.",
      "",
    ],
    [
      "wal_level",
      "logical",
      "replica",
      "Write-ahead log",
      "Sets the level of information written to the WAL.",
      "",
    ],
    [
      "archive_mode",
      "on",
      "off",
      "Write-ahead log",
      "Allows archiving of WAL files using archive_command.",
      "",
    ],
    [
      "idle_in_transaction_session_timeout",
      "0",
      "0",
      "Client defaults",
      "Sets the maximum allowed idle time between queries, when in a transaction.",
      "",
    ],
    [
      "statement_timeout",
      "0",
      "0",
      "Client defaults",
      "Sets the maximum allowed duration of any statement.",
      "",
    ],
    [
      "random_page_cost",
      "1.1",
      "4",
      "Planner",
      "Sets the planner's estimate of the cost of a nonsequentially fetched disk page.",
      "",
    ],
    [
      "autovacuum_vacuum_scale_factor",
      "0.2",
      "0.2",
      "Autovacuum",
      "Number of tuple updates or deletes prior to vacuum as a fraction of reltuples.",
      "",
    ],
    [
      "max_worker_processes",
      "16",
      "8",
      "Resources",
      "Maximum number of concurrent worker processes.",
      "Restart needed",
    ],
  ] as [string, string, string, string, string, string][]
).map(([name, value, standard, kind, description, note]) => ({
  name,
  value,
  standard,
  kind,
  description,
  changed: value !== standard,
  note: note || undefined,
}));
