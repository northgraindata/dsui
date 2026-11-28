/*
 * Invented background work and server facts, shaped like `system.mutations`,
 * `merges`, `replicas`, `replication_queue`, `dictionaries`, `disks`,
 * `detached_parts`, `backups`, `clusters`, `users`, `roles` and `settings`.
 */

import { seeded } from "../shared/format";
import { ago } from "../shared/time";
import { broken } from "./access";
import { CROWDED, partsOf, tableByKey, tables } from "./catalog";

export const server = {
  version: "24.8.14.39",
  cluster: "prod",
  shards: 3,
  replicas: 2,
  host: "ch-prod-1a",
  uptimeDays: 41,
  memory: 128 * 1024 ** 3,
  memoryUsed: 71.4 * 1024 ** 3,
  /** `parts_to_delay_insert` and `parts_to_throw_insert`. */
  delayAt: 1000,
  throwAt: 3000,
};

export interface Mutation {
  id: string;
  table: string;
  command: string;
  created: Date;
  partsLeft: number;
  done: boolean;
  failed?: { part: string; at: Date; reason: string };
}

export const mutations: Mutation[] = [
  ...(broken
    ? [
        {
          id: "mutation_0000000219.txt",
          table: "billing.invoices",
          command:
            "UPDATE amount = toDecimal64(amount_text, 4) WHERE day >= '2026-10-01'",
          created: ago(312),
          partsLeft: 14,
          done: false,
          failed: {
            part: "202610_884_884_0",
            at: ago(2),
            reason:
              "Code: 6. DB::Exception: Cannot parse string 'n/a' as Decimal(18, 4): syntax error at begin of string. Note: there are toDecimal64OrZero and toDecimal64OrNull functions, which returns zero/NULL instead of throwing exception.",
          },
        },
      ]
    : []),
  {
    id: "mutation_0000000087.txt",
    table: "billing.usage_daily",
    command: "DELETE WHERE day = '2026-11-26'",
    created: ago(6),
    partsLeft: 3,
    done: false,
  },
  ...Array.from({ length: 34 }, (_, index): Mutation => {
    const done = [
      "events.events",
      "billing.invoices",
      "billing.usage_daily",
      "logs.audit_daily",
      "marketing.campaign_touches",
    ];
    const commands = [
      "DELETE WHERE tenant_id = 977",
      "UPDATE country = 'XK' WHERE country = 'KS'",
      "MATERIALIZE INDEX idx_url",
      "DELETE WHERE user_id IN (SELECT user_id FROM raw.gdpr_requests)",
    ];
    return {
      id: `mutation_${String(86 - index).padStart(10, "0")}.txt`,
      table: done[index % done.length] as string,
      command: commands[index % commands.length] as string,
      created: ago(1440 * index + 400),
      partsLeft: 0,
      done: true,
    };
  }),
];

export interface Merge {
  table: string;
  part: string;
  parts: number;
  progress: number;
  elapsed: number;
  size: number;
  memory: number;
  mutation: boolean;
}

export const merges: Merge[] = [
  {
    table: "events.events",
    part: "202611_118201_119884_5",
    parts: 7,
    progress: 0.82,
    elapsed: 1_284,
    size: 148 * 1024 ** 3,
    memory: 1.9 * 1024 ** 3,
    mutation: false,
  },
  {
    table: CROWDED,
    part: "20261127_90112_90240_3",
    parts: 100,
    progress: 0.37,
    elapsed: 212,
    size: 6.1 * 1024 ** 3,
    memory: 620 * 1024 ** 2,
    mutation: false,
  },
  {
    table: "logs.application",
    part: "20261127_4410_4561_4",
    parts: 12,
    progress: 0.55,
    elapsed: 96,
    size: 21 * 1024 ** 3,
    memory: 780 * 1024 ** 2,
    mutation: false,
  },
  {
    table: "billing.usage_daily",
    part: "202611_201_219_2_231",
    parts: 1,
    progress: 0.09,
    elapsed: 6,
    size: 410 * 1024 ** 2,
    memory: 96 * 1024 ** 2,
    mutation: true,
  },
];

export interface QueueEntry {
  type: string;
  part: string;
  created: Date;
  tries: number;
  postponed: number;
  executing: boolean;
  error?: string;
}

export interface Replica {
  table: string;
  replica: string;
  readonly: boolean;
  sessionExpired: boolean;
  /** Seconds behind. */
  delay: number;
  queue: QueueEntry[];
  active: number;
  total: number;
  error?: string;
}

const lagging = "logs.access";
const lost = "events.sessions";

export const replicas: Replica[] = tables
  .filter((table) => table.engine.startsWith("Replicated"))
  .map((table) => {
    const behind = broken && table.key === lagging;
    const readonly = broken && table.key === lost;
    return {
      table: table.key,
      replica: server.host,
      readonly,
      sessionExpired: readonly,
      delay: behind ? 1_460 : 0,
      active: readonly ? 1 : 2,
      total: 2,
      error: readonly
        ? "Code: 999. Coordination::Exception: Coordination error: Session expired, path /clickhouse/tables/01/events/sessions/log."
        : undefined,
      queue: behind
        ? Array.from({ length: 38 }, (_, index) => ({
            type: index % 3 ? "GET_PART" : "MERGE_PARTS",
            part: `20261127_${7100 + index}_${7100 + index}_0`,
            created: ago(24 - index / 2),
            tries: index === 0 ? 211 : 0,
            postponed: index === 0 ? 4 : 12,
            executing: index === 0,
            error:
              index === 0
                ? "Code: 210. DB::NetException: Connection refused (ch-prod-1b:9009). (NETWORK_ERROR)"
                : undefined,
          }))
        : [],
    };
  });

export const replicaTrouble = replicas.filter(
  (item) => item.readonly || item.delay > 300,
);

export interface Dictionary {
  key: string;
  status: "LOADED" | "FAILED" | "NOT_LOADED" | "LOADING";
  type: string;
  elements: number;
  memory: number;
  source: string;
  loaded?: Date;
  error?: string;
}

export const dictionaries: Dictionary[] = [
  {
    key: "billing.plan_prices",
    status: "LOADED",
    type: "Hashed",
    elements: 42,
    memory: 18_432,
    source: "ClickHouse: billing.plan_prices_source",
    loaded: ago(7),
  },
  {
    key: "events.geo_regions",
    status: "LOADED",
    type: "Flat",
    elements: 249,
    memory: 96_256,
    source: "ClickHouse: events.geo_regions_source",
    loaded: ago(4),
  },
  {
    key: "marketing.campaign_names",
    status: broken ? "FAILED" : "LOADED",
    type: broken ? "" : "Hashed",
    elements: broken ? 0 : 18_240,
    memory: broken ? 0 : 3_604_480,
    source: "PostgreSQL: crm.campaigns",
    loaded: broken ? undefined : ago(3),
    error: broken
      ? 'Code: 614. DB::Exception: Failed to connect to PostgreSQL: connection to server at "crm-db.internal" (10.4.2.19), port 5432 failed: Connection refused. (POSTGRESQL_CONNECTION_FAILURE)'
      : undefined,
  },
];

export interface ViewFailure {
  view: string;
  source: string;
  count: number;
  at: Date;
  reason: string;
}

/** From `system.query_views_log`. */
export const viewFailures: ViewFailure[] = broken
  ? [
      {
        view: "analytics.daily_revenue_mv",
        source: "billing.invoices",
        count: 41,
        at: ago(11),
        reason:
          "Code: 395. DB::Exception: unknown currency XTS: while pushing to view analytics.daily_revenue_mv. (FUNCTION_THROW_IF_VALUE_IS_NON_ZERO)",
      },
    ]
  : [];

export const GiB = 1024 ** 3;
const stored = tables.reduce((sum, table) => sum + table.compressed, 0);

export const disks = [
  {
    name: "default",
    type: "Local",
    path: "/var/lib/clickhouse/",
    total: Math.round(stored / (broken ? 0.865 : 0.58)),
    free: 0,
  },
  {
    name: "cold",
    type: "ObjectStorage",
    path: "s3://acme-clickhouse-cold/",
    total: 0,
    free: 0,
  },
].map((disk) => ({ ...disk, free: disk.total ? disk.total - stored : 0 }));

/** Free space on `default` over two weeks, from `asynchronous_metric_log`. */
export const diskHistory = Array.from({ length: 14 }, (_, index) => {
  const main = disks[0] as (typeof disks)[number];
  const wobble = seeded(`disk:${index}`)() * 0.012;
  return {
    at: ago((13 - index) * 1440),
    used: Math.round(stored * (broken ? 0.84 + index * 0.0123 : 0.97 + wobble)),
    total: main.total,
  };
});

export const detached = broken
  ? [
      {
        table: "logs.application",
        part: "broken-on-start_20261119_2201_2201_0",
        reason: "broken-on-start",
        bytes: 3.4 * GiB,
        at: ago(1440 * 8),
      },
      {
        table: "events.events",
        part: "202609_77120_77120_0",
        reason: "",
        bytes: 41.2 * GiB,
        at: ago(1440 * 3),
      },
      {
        table: "billing.invoices",
        part: "ignored_202608_12_12_0",
        reason: "ignored",
        bytes: 210 * 1024 ** 2,
        at: ago(1440 * 61),
      },
    ]
  : [];

export const backups = Array.from({ length: 14 }, (_, index) => {
  const failed = broken && index === 3;
  return {
    id: `nightly-2026-11-${String(27 - index).padStart(2, "0")}`,
    status: failed ? "BACKUP_FAILED" : "BACKUP_CREATED",
    started: ago(index * 1440 + 660),
    seconds: failed ? 912 : 2_400 + Math.round(seeded(`b${index}`)() * 500),
    size: failed ? 0 : stored * (0.97 - index * 0.008),
    error: failed
      ? "Code: 499. DB::Exception: The request signature we calculated does not match the signature you provided. (S3_ERROR)"
      : "",
  };
});

export const clusterHosts = Array.from({ length: server.shards }, (_, shard) =>
  Array.from({ length: server.replicas }, (_, replica) => ({
    shard: shard + 1,
    replica: replica + 1,
    host: `ch-prod-${shard + 1}${"ab"[replica]}`,
    local: shard === 0 && replica === 0,
    errors: broken && shard === 0 && replica === 1 ? 211 : 0,
  })),
).flat();

export const accounts = [
  {
    name: "default",
    storage: "users_xml",
    auth: "sha256_password",
    hosts: "127.0.0.1",
    roles: [] as string[],
  },
  {
    name: "app_api",
    storage: "local_directory",
    auth: "sha256_password",
    hosts: "10.4.0.0/16",
    roles: ["reader_events", "reader_analytics"],
  },
  {
    name: "dbt_runner",
    storage: "local_directory",
    auth: "sha256_password",
    hosts: "10.4.8.0/24",
    roles: ["transformer"],
  },
  {
    name: "grafana",
    storage: "local_directory",
    auth: "sha256_password",
    hosts: "10.4.3.12",
    roles: ["reader_logs"],
  },
  {
    name: "etl_loader",
    storage: "local_directory",
    auth: "ssl_certificate",
    hosts: "10.4.0.0/16",
    roles: ["writer_raw", "writer_events"],
  },
  {
    name: "ml_training",
    storage: "local_directory",
    auth: "sha256_password",
    hosts: "10.9.0.0/16",
    roles: ["reader_events"],
  },
  {
    name: "kamila",
    storage: "ldap",
    auth: "ldap",
    hosts: "Any",
    roles: ["analyst"],
  },
  {
    name: "marek",
    storage: "ldap",
    auth: "ldap",
    hosts: "Any",
    roles: ["analyst", "admin"],
  },
];

export const roles: { name: string; grants: string[] }[] = [
  { name: "admin", grants: ["ALL ON *.* WITH GRANT OPTION"] },
  {
    name: "analyst",
    grants: [
      "SELECT ON analytics.*",
      "SELECT ON billing.*",
      "SELECT ON events.*",
      "SELECT ON marketing.*",
    ],
  },
  { name: "reader_analytics", grants: ["SELECT ON analytics.*"] },
  {
    name: "reader_events",
    grants: ["SELECT ON events.*", "dictGet ON events.geo_regions"],
  },
  { name: "reader_logs", grants: ["SELECT ON logs.*"] },
  {
    name: "transformer",
    grants: [
      "SELECT ON *.*",
      "CREATE, DROP, INSERT, ALTER ON analytics.*",
      "ALTER DELETE ON billing.usage_daily",
    ],
  },
  { name: "writer_events", grants: ["INSERT ON events.*"] },
  { name: "writer_raw", grants: ["INSERT ON raw.*"] },
];

export const settings = [
  [
    "max_memory_usage",
    "42949672960",
    "0",
    "Session",
    "Maximum memory one query may use.",
  ],
  ["max_execution_time", "120", "0", "Session", "Seconds one query may run."],
  [
    "max_threads",
    "16",
    "'auto(32)'",
    "Session",
    "Threads that process one query.",
  ],
  [
    "join_algorithm",
    "grace_hash",
    "default",
    "Session",
    "How joins are executed.",
  ],
  [
    "use_uncompressed_cache",
    "1",
    "0",
    "Session",
    "Whether to cache decompressed blocks.",
  ],
  [
    "max_concurrent_queries",
    "200",
    "0",
    "Server",
    "Queries the server runs at once.",
  ],
  [
    "max_server_memory_usage_to_ram_ratio",
    "0.85",
    "0.9",
    "Server",
    "Share of RAM the server may use.",
  ],
  [
    "background_pool_size",
    "32",
    "16",
    "Server",
    "Threads for merges and mutations.",
  ],
  [
    "mark_cache_size",
    "10737418240",
    "5368709120",
    "Server",
    "Bytes cached for index marks.",
  ],
  [
    "parts_to_delay_insert",
    "1000",
    "1000",
    "MergeTree",
    "Active parts in one partition at which inserts slow down.",
  ],
  [
    "parts_to_throw_insert",
    "3000",
    "3000",
    "MergeTree",
    "Active parts in one partition at which inserts are rejected.",
  ],
  [
    "max_replicated_merges_in_queue",
    "32",
    "1000",
    "MergeTree",
    "Merges a replica may queue.",
  ],
].map(
  ([name = "", value = "", standard = "", scope = "", description = ""]) => ({
    name,
    value,
    standard,
    scope,
    description,
    changed: value !== standard,
  }),
);

export const crowded = broken ? tableByKey.get(CROWDED) : undefined;
export const crowdedParts = crowded ? partsOf(crowded) : 0;
