import { defineFixtures, type Shape } from "../../ui-fixtures/src";

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

const stretch = (text: string, shape: Shape) =>
  shape.longText ? `${text}_${"x".repeat(48)}` : text;

const emptyOr = <T>(shape: Shape, items: readonly T[]): T[] =>
  shape.rows ? [...items] : [];

const paged = (
  items: Record<string, unknown>[],
  extra: Record<string, unknown> = {},
) => ({
  items,
  total: items.length,
  ...extra,
});

const SAMPLE_SQL =
  "SELECT toStartOfMinute(timestamp) AS minute, level, count()\nFROM logs.application\nWHERE service = 'checkout' AND timestamp > now() - INTERVAL 6 HOUR\nGROUP BY minute, level\nORDER BY minute";

export default defineFixtures({
  params: {
    database: "analytics",
    table: "orders",
    hash: "0x84a2c91f",
    id: "q-94812",
    table_replica: "events.events",
  },
  resources: {
    "overview-metrics": (shape) => ({
      runningCount: shape.rows ? 3 : 0,
      longestNote: shape.rows ? "Longest 19.4 s" : "Idle",
      memoryUsed: 71.4 * GiB,
      memoryNote: "of 128 GiB",
      memoryShare: 71.4 / 128,
      diskTitle: "Disk default",
      diskUsedLabel: "62%",
      diskFreeLabel: "1.42 TiB free",
      diskShare: 0.62,
      replicationValue: shape.rows ? "2 of 6" : "No replicas",
      replicationNote: shape.rows ? "replicas need attention" : "Single node",
    }),
    "overview-issues": (shape) => ({
      title: "Issues",
      total: shape.rows ? 2 : 0,
      items: emptyOr(shape, [
        {
          id: "replica-delay",
          title: "Replica behind: events.events",
          streak: 1,
          cause: "6m 52s behind leader (48 in queue).",
          detail: "2 of 2 replicas active",
          path: "/cluster/replicas/events.events",
          log: [],
          history: [],
          record: {},
        },
        {
          id: "mutation-failed",
          title: "Failed mutation: billing.invoices",
          streak: 1,
          cause:
            "Code: 6. DB::Exception: Cannot parse string 'n/a' as Decimal(18, 4)",
          detail: "mutation_0000000219.txt · 14 parts left",
          path: "/operations/mutations/mutation_0000000219.txt",
          log: [
            "UPDATE amount = toDecimal64(amount_text, 4) WHERE day >= '2026-10-01'",
          ],
          history: [],
          record: {
            database: "billing",
            table: "invoices",
            id: "mutation_0000000219.txt",
          },
        },
      ]),
      all: { label: "See catalog", path: "/catalog" },
      calm: {
        title: "Nothing is failing",
        text: "Replicas, parts, and mutations look healthy.",
      },
    }),
    "costliest-patterns": (shape) => ({
      empty: "No finished queries in the last 24 hours.",
      items: emptyOr(shape, [
        {
          key: "0x84a2c91f",
          path: "/queries/patterns/0x84a2c91f",
          title: stretch(
            "SELECT toStartOfMinute(timestamp) AS minute, level, count() FROM logs.application",
            shape,
          ),
          mono: true,
          detail: "41.2k runs · p50 84 ms",
          figure: { text: "57.7m", share: 0.87 },
        },
        {
          key: "0x2b10e48a",
          path: "/queries/patterns/0x2b10e48a",
          title:
            "SELECT event, count() AS total, uniq(user_id) AS users FROM events.events_distributed",
          mono: true,
          detail: "18.6k runs · p50 212 ms",
          figure: { text: "1.10h", share: 1 },
        },
        {
          key: "0x7c9012dd",
          path: "/queries/patterns/0x7c9012dd",
          title:
            "SELECT url, count() AS views FROM events.events WHERE properties LIKE '%black_friday%'",
          mono: true,
          detail: "38 runs · p50 18.4 s",
          figure: { text: "11.6m", share: 0.18 },
        },
      ]),
    }),
    "recent-errors": (shape) => ({
      empty: "No failed queries in the last 24 hours.",
      items: emptyOr(shape, [
        {
          key: "q-94812",
          path: "/queries/q-94812",
          title:
            "SELECT count() FROM billing.invoices WHERE toDecimal64(amount_text, 4) > 100",
          mono: true,
          at: "2m ago",
          detail: "Code 6: Cannot parse string 'n/a' as Decimal(18, 4)",
        },
        {
          key: "q-94805",
          path: "/queries/q-94805",
          title:
            "SELECT * FROM events.events WHERE ts > now() - INTERVAL 90 DAY ORDER BY ts",
          mono: true,
          at: "14m ago",
          detail: "Memory limit (for query) exceeded",
        },
      ]),
    }),
    "processes-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            queryId: "proc-184",
            queryLine: stretch(
              "SELECT url, count() AS views FROM events.events WHERE properties LIKE '%campaign=black_friday%'",
              shape,
            ),
            meta: "kamila · 142M rows (18.4 GiB)",
            memoryLabel: "4.12 GiB",
            elapsed: {
              since: new Date(Date.now() - 19_400).toISOString(),
              active: true,
              label: "19.4 s",
            },
          },
          {
            queryId: "proc-180",
            queryLine:
              "INSERT INTO events.events_local SELECT * FROM kafka_events_stream",
            meta: "etl_loader · 840k rows (210 MiB)",
            memoryLabel: "420 MiB",
            elapsed: {
              since: new Date(Date.now() - 3_200).toISOString(),
              active: true,
              label: "3.2 s",
            },
          },
        ]),
        { choices: { user: ["etl_loader", "kamila"] }, supports: ["user"] },
      ),
    "patterns-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            hash: "0x84a2c91f",
            queryLine: stretch(
              "SELECT toStartOfMinute(timestamp) AS minute, level, count() FROM logs.application",
              shape,
            ),
            meta: "grafana · Select",
            runsLabel: "41.2k",
            p50Label: "84 ms",
            p95Label: "310 ms",
            metricLabel: "57.7m",
          },
          {
            hash: "0x2b10e48a",
            queryLine:
              "SELECT event, count() AS total, uniq(user_id) AS users FROM events.events_distributed",
            meta: "app_api · Select",
            runsLabel: "18.6k",
            p50Label: "212 ms",
            p95Label: "1.84 s",
            metricLabel: "1.10h",
          },
        ]),
        {
          choices: { user: ["app_api", "grafana"] },
          supports: ["user", "kind", "sort"],
        },
      ),
    "pattern-detail": () => ({
      hash: "0x84a2c91f",
      title: "Pattern 0x84a2c91f",
      sample: SAMPLE_SQL,
      sqlPath: `/sql?sql=${encodeURIComponent(SAMPLE_SQL)}`,
      tiles: [
        { label: "Runs (24h)", value: "41.2k" },
        { label: "Median (p50)", value: "84 ms" },
        { label: "Tail (p95)", value: "310 ms" },
        { label: "Peak memory", value: "64 MiB" },
      ],
      facts: [
        { label: "Kind", value: "Select" },
        { label: "Primary user", value: "grafana" },
        { label: "Read per run", value: "2.4M rows (184 MiB)" },
        { label: "Failed (24h)", value: "0" },
      ],
    }),
    "executions-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "q-94812",
            queryLine: stretch(
              "SELECT count() FROM billing.invoices WHERE toDecimal64(amount_text, 4) > 100",
              shape,
            ),
            meta: "dbt_runner · Cannot parse string 'n/a' as Decimal(18, 4)",
            stateTone: "unavailable",
            stateLabel: "Failed",
            user: "dbt_runner",
            durationLabel: "412 ms",
            readLabel: "1.2M rows",
            readDetail: "12.4 MiB",
            memoryLabel: "48 MiB",
            at: "2026-02-01T11:58:00.000Z",
          },
          {
            id: "q-94811",
            queryLine: SAMPLE_SQL,
            meta: "grafana · Select",
            stateTone: "healthy",
            stateLabel: "Finished",
            user: "grafana",
            durationLabel: "84 ms",
            readLabel: "2.4M rows",
            readDetail: "184 MiB",
            memoryLabel: "64 MiB",
            at: "2026-02-01T11:57:00.000Z",
          },
        ]),
        {
          choices: { user: ["dbt_runner", "grafana"] },
          supports: ["state", "user"],
        },
      ),
    "execution-detail": () => ({
      id: "q-94812",
      title: "Query q-94812",
      query:
        "SELECT count() FROM billing.invoices WHERE toDecimal64(amount_text, 4) > 100",
      sqlPath: `/sql?sql=${encodeURIComponent("SELECT count() FROM billing.invoices WHERE toDecimal64(amount_text, 4) > 100")}`,
      exception:
        "Code: 6. DB::Exception: Cannot parse string 'n/a' as Decimal(18, 4)",
      exceptions: [
        {
          text: "Code: 6. DB::Exception: Cannot parse string 'n/a' as Decimal(18, 4)",
        },
      ],
      tiles: [
        { label: "Status", value: "Failed" },
        { label: "Duration", value: "412 ms" },
        { label: "Read", value: "1.2M rows (12.4 MiB)" },
        { label: "Memory", value: "48 MiB" },
      ],
    }),
    "catalog-page-items": (shape) =>
      paged(
        emptyOr(shape, [
          {
            key: "analytics.orders",
            database: "analytics",
            name: stretch("orders", shape),
            kind: "table",
            kindIcon: "table",
            kindLabel: "Table",
            engine: "ReplicatedMergeTree",
            subtitle: "analytics · ReplicatedMergeTree",
            rowEstimate: "≈ 128M",
            sizeLabel: "14.2 GiB",
            ratioLabel: "5.4×",
            partsLabel: "184",
          },
          {
            key: "events.events",
            database: "events",
            name: "events",
            kind: "table",
            kindIcon: "table",
            kindLabel: "Table",
            engine: "ReplicatedMergeTree",
            subtitle: "events · ReplicatedMergeTree",
            rowEstimate: "≈ 2.4B",
            sizeLabel: "312 GiB",
            ratioLabel: "6.8×",
            partsLabel: "1,420",
          },
          {
            key: "analytics.daily_revenue_mv",
            database: "analytics",
            name: "daily_revenue_mv",
            kind: "materialized-view",
            kindIcon: "activity",
            kindLabel: "Materialized view",
            engine: "MaterializedView",
            subtitle: "analytics · MaterializedView",
            rowEstimate: "—",
            sizeLabel: "—",
            ratioLabel: "—",
            partsLabel: "—",
          },
        ]),
        {
          choices: {
            database: ["analytics", "events"],
            engine: ["MaterializedView", "ReplicatedMergeTree"],
          },
          supports: ["kind", "database", "engine", "sort"],
        },
      ),
    "table-detail": () => ({
      key: "analytics.orders",
      database: "analytics",
      name: "orders",
      kind: "table",
      engine: "ReplicatedMergeTree",
      partitionBy: "toYYYYMM(created_at)",
      orderBy: "(tenant_id, created_at, order_id)",
      ttl: "created_at + INTERVAL 365 DAY",
      rows: 128_400_000,
      compressed: 14.2 * GiB,
      uncompressed: 76.6 * GiB,
      parts: 184,
      selectQuery: "",
      tiles: [
        { label: "Rows", value: "≈ 128M" },
        { label: "On disk", value: "14.2 GiB" },
        { label: "Compression", value: "5.4×" },
        { label: "Active parts", value: "184" },
      ],
    }),
    "ch-table-columns": (shape) =>
      emptyOr(shape, [
        {
          name: stretch("tenant_id", shape),
          type: "UInt32",
          badges: ["Sorting key"],
          examples: "CODEC(ZSTD(1))",
          compression: "210 MiB (2.4×)",
        },
        {
          name: "created_at",
          type: "DateTime64(3)",
          badges: ["Partition", "Sorting key"],
          examples: "CODEC(Delta, ZSTD(1))",
          compression: "390 MiB (2.6×)",
        },
        {
          name: "amount_cents",
          type: "Int64",
          badges: [],
          examples: "CODEC(ZSTD(1))",
          compression: "410 MiB (2.5×)",
        },
      ]),
    "ch-table-partitions": (shape) =>
      emptyOr(shape, [
        {
          partition: "202611",
          parts: 42,
          rows: 18_420_000,
          bytes: 2.1 * GiB,
          rowsLabel: "18.4M",
          sizeLabel: "2.1 GiB",
        },
        {
          partition: "202610",
          parts: 64,
          rows: 24_100_000,
          bytes: 2.8 * GiB,
          rowsLabel: "24.1M",
          sizeLabel: "2.8 GiB",
        },
      ]),
    "ch-table-preview-columns": () => [
      { key: "tenant_id", label: "tenant_id" },
      { key: "created_at", label: "created_at" },
      { key: "amount_cents", label: "amount_cents" },
    ],
    "ch-table-preview": (shape) =>
      emptyOr(shape, [
        {
          tenant_id: 4182,
          created_at: "2026-11-30 14:21:08",
          amount_cents: 12900,
        },
        {
          tenant_id: 1094,
          created_at: "2026-11-30 14:20:44",
          amount_cents: 4900,
        },
      ]),
    "workbench-schema": (shape) => ({
      relations: emptyOr(shape, [
        {
          schema: "analytics",
          name: stretch("orders", shape),
          kind: "table",
          qualified: "`analytics`.`orders`",
          columns: [
            { name: "tenant_id", type: "UInt32", nullable: false },
            { name: "created_at", type: "DateTime64(3)", nullable: false },
            { name: "amount_cents", type: "Int64", nullable: false },
          ],
        },
        {
          schema: "events",
          name: "events",
          kind: "table",
          qualified: "`events`.`events`",
          columns: [
            { name: "ts", type: "DateTime64(3)", nullable: false },
            { name: "event", type: "LowCardinality(String)", nullable: false },
            { name: "user_id", type: "UInt64", nullable: false },
          ],
        },
      ]),
    }),
    "analyze-available": () => ({ available: false }),
    "mutations-list": (shape) =>
      emptyOr(shape, [
        {
          id: "mutation_0000000219.txt",
          tableName: "billing.invoices",
          command: stretch(
            "UPDATE amount = toDecimal64(amount_text, 4) WHERE day >= '2026-10-01'",
            shape,
          ),
          stateTone: "unavailable",
          stateLabel: "Failed",
          partsLeft: 14,
          partsLabel: "14 left",
        },
        {
          id: "mutation_0000000087.txt",
          tableName: "billing.usage_daily",
          command: "DELETE WHERE day = '2026-11-26'",
          stateTone: "info",
          stateLabel: "Running",
          partsLeft: 3,
          partsLabel: "3 left",
        },
      ]),
    "mutation-detail": () => ({
      id: "mutation_0000000219.txt",
      table: "billing.invoices",
      command:
        "UPDATE amount = toDecimal64(amount_text, 4) WHERE day >= '2026-10-01'",
      partsLeft: 14,
      isDone: false,
      failReason:
        "Code: 6. DB::Exception: Cannot parse string 'n/a' as Decimal(18, 4)",
      tiles: [
        { label: "Table", value: "billing.invoices" },
        { label: "Status", value: "Failed" },
        { label: "Parts left", value: "14" },
      ],
    }),
    "merges-list": (shape) =>
      emptyOr(shape, [
        {
          tableName: "events.events",
          detail: "12 parts · 4.8 GiB · 640 MiB memory · 68%",
          elapsed: {
            since: new Date(Date.now() - 42_100).toISOString(),
            active: true,
            label: "42.1 s",
          },
        },
      ]),
    "cluster-hosts": (shape) =>
      emptyOr(shape, [
        {
          host: "ch-prod-1a",
          cluster: "prod",
          shardLabel: "Shard 1",
          port: 9000,
          stateLabel: "Local",
          stateTone: "healthy",
        },
        {
          host: "ch-prod-1b",
          cluster: "prod",
          shardLabel: "Shard 1",
          port: 9000,
          stateLabel: "OK",
          stateTone: "healthy",
        },
      ]),
    "replicas-list": (shape) =>
      emptyOr(shape, [
        {
          key: "events.events",
          replicasLabel: "2 / 2",
          queueSize: 48,
          delayLabel: "6m 52s",
          stateLabel: "Delayed",
          stateTone: "warning",
        },
        {
          key: "analytics.orders",
          replicasLabel: "2 / 2",
          queueSize: 0,
          delayLabel: "0 s",
          stateLabel: "In sync",
          stateTone: "healthy",
        },
      ]),
    "replica-detail": () => ({
      table: "events.events",
      title: "events.events",
      tiles: [
        { label: "Status", value: "Delayed" },
        { label: "Queue", value: "48" },
        { label: "Delay", value: "6m 52s" },
        { label: "Parts to check", value: "2" },
      ],
      facts: [
        {
          label: "ZooKeeper path",
          value: "/clickhouse/tables/01/events/events",
        },
        { label: "Active / total replicas", value: "2 / 2" },
        { label: "Read-only", value: "No" },
      ],
    }),
    "storage-disks": (shape) =>
      emptyOr(shape, [
        {
          name: "default",
          type: "local",
          usedLabel: "62%",
          freeLabel: "1.42 TiB free of 3.74 TiB",
        },
        {
          name: "s3_cold",
          type: "s3",
          usedLabel: "No limit",
          freeLabel: "s3://ch-cold-prod/",
        },
      ]),
    "storage-by-database": (shape) =>
      emptyOr(shape, [
        { name: "events", tablesLabel: "14 tables", sizeLabel: "340 GiB" },
        { name: "logs", tablesLabel: "6 tables", sizeLabel: "96 GiB" },
        { name: "analytics", tablesLabel: "8 tables", sizeLabel: "38 GiB" },
      ]),
    "storage-largest": (shape) =>
      emptyOr(shape, [
        {
          database: "events",
          name: "events",
          engine: "ReplicatedMergeTree",
          sizeLabel: "312 GiB",
        },
        {
          database: "logs",
          name: "application",
          engine: "MergeTree",
          sizeLabel: "96 GiB",
        },
      ]),
    "storage-detached": (shape) =>
      emptyOr(shape, [
        {
          tableName: "events.events",
          name: "broken-on-20261124_12_12_0",
          reason: "broken-part",
          sizeLabel: "148 MiB",
        },
      ]),
    "storage-backups": (shape) =>
      emptyOr(shape, [
        {
          id: "backup-20261130-0300",
          status: "BACKUP_CREATED",
          stateTone: "healthy",
          sizeLabel: "412 GiB",
        },
      ]),
    "access-users": (shape) =>
      emptyOr(shape, [
        {
          name: "app_api",
          rolesLabel: "app_reader",
          auth: "sha256_password",
          hosts: "10.0.0.0/8",
          storage: "local directory",
        },
        {
          name: "dbt_runner",
          rolesLabel: "analytics_writer",
          auth: "sha256_password",
          hosts: "::/0",
          storage: "local directory",
        },
      ]),
    "access-roles": (shape) =>
      emptyOr(shape, [
        { name: "app_reader", storage: "local directory" },
        { name: "analytics_writer", storage: "local directory" },
      ]),
    "settings-page-items": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: stretch("max_concurrent_queries", shape),
            value: "100",
            type: "UInt64",
            tags: [],
            description: "Maximum number of simultaneously processed queries",
          },
          {
            name: "max_memory_usage",
            value: "42949672960",
            type: "UInt64",
            tags: ["Changed"],
            description: "Maximum memory usage for processing a single query",
          },
        ]),
        { supports: ["changed"] },
      ),
  },
  actions: {
    "run-query": () => ({
      columns: [
        { key: "minute", label: "minute" },
        { key: "level", label: "level" },
        { key: "cnt", label: "count()" },
      ],
      rows: [
        { minute: "2026-11-30 14:20:00", level: "INFO", cnt: 18420 },
        { minute: "2026-11-30 14:21:00", level: "WARN", cnt: 312 },
      ],
      rowCount: 2,
      elapsedMs: 42,
    }),
    "explain-query": () => ({
      plan: "Expression ((Projection + Before ORDER BY))\n  MergingAggregated\n    ReadFromMergeTree (logs.application)\n    Indexes:\n      PrimaryKey: Condition: (service in ['checkout'])",
    }),
    "analyze-query": () => ({
      elapsedMs: 42,
      readRows: "2.4M",
      readBytes: "184 MiB",
      memory: "64 MiB",
    }),
    "cancel-query": () => ({ ok: true, id: "proc-184" }),
    "create-database": () => ({ ok: true, database: "staging" }),
    "table-command": () => ({ ok: true }),
    "summarize-table": () => ({
      rows: 128_400_000,
      columns: 14,
      parts: 184,
      compressed: "14.2 GiB",
    }),
    "kill-mutation": () => ({ ok: true, id: "mutation_0000000219.txt" }),
  },
});
