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

const SESSIONS = [
  {
    pid: 4121,
    queryLine: "UPDATE sales.orders SET status = 'paid' WHERE id = $1",
    meta: "PID 4121 · checkout-api · app_rw · app",
    stateLabel: "Idle in transaction",
    stateTone: "unavailable",
    waitDetail: "6 sessions wait behind it",
    runningFor: "14m 12s",
    canCancel: true,
  },
  {
    pid: 4188,
    queryLine: "UPDATE sales.orders SET status = 'shipped' WHERE id = 48211",
    meta: "PID 4188 · fulfilment-worker · worker · app",
    stateLabel: "Waiting for a lock",
    stateTone: "unavailable",
    waitDetail: "Blocked by PID 4121",
    runningFor: "11m 36s",
    canCancel: true,
  },
  {
    pid: 4203,
    queryLine: "ALTER TABLE sales.orders ADD COLUMN channel text",
    meta: "PID 4203 · migrate · owner · app",
    stateLabel: "Waiting for a lock",
    stateTone: "unavailable",
    waitDetail: "Blocked by PID 4188, 4121",
    runningFor: "6m 6s",
    canCancel: true,
  },
  {
    pid: 3902,
    queryLine:
      "SELECT a.plan, date_trunc('week', o.created_at) AS week, sum(o.amount) FROM sales.orders o JOIN auth.accounts a ON a.id = o.account_id GROUP BY 1, 2",
    meta: "PID 3902 · metabase · bi_reader · app",
    stateLabel: "Active",
    stateTone: "info",
    waitDetail: "",
    runningFor: "3m 12s",
    canCancel: true,
  },
  {
    pid: 3977,
    queryLine:
      "CREATE TABLE analytics.orders_enriched AS SELECT * FROM sales.orders JOIN auth.accounts ON accounts.id = orders.account_id",
    meta: "PID 3977 · dbt · transformer · app",
    stateLabel: "Active",
    stateTone: "info",
    waitDetail: "IO: DataFileRead",
    runningFor: "1m 6s",
    canCancel: true,
  },
  {
    pid: 5007,
    queryLine: "COMMIT",
    meta: "PID 5007 · web · app_ro · app",
    stateLabel: "Idle",
    stateTone: "muted",
    waitDetail: "",
    runningFor: "120 ms",
    canCancel: false,
  },
];

const STATEMENTS = [
  {
    id: "101",
    queryLine:
      "SELECT o.*, a.plan FROM sales.orders o JOIN auth.accounts a ON a.id = o.account_id WHERE o.created_at > $1 ORDER BY o.created_at DESC LIMIT $2",
    meta: "184 K calls · 3.68 M rows",
    totalTime: "1h 12m",
    meanTime: "23.4 ms",
    cacheHit: "98.2%",
    tempSpilled: "—",
  },
  {
    id: "102",
    queryLine:
      "SELECT event, count(*) FROM public.events_2026_11 WHERE properties ->> 'campaign' = $1 GROUP BY 1",
    meta: "4,820 calls · 19.3 K rows",
    totalTime: "41m 8s",
    meanTime: "512 ms",
    cacheHit: "91.4%",
    tempSpilled: "184 MiB",
  },
  {
    id: "103",
    queryLine: "UPDATE sales.orders SET status = $1 WHERE id = $2",
    meta: "62.1 K calls · 62.1 K rows",
    totalTime: "18m 44s",
    meanTime: "18.1 ms",
    cacheHit: "99.7%",
    tempSpilled: "—",
  },
];

const CATALOG_ITEMS = [
  {
    key: "app.public.partitioned.events_2026_11",
    database: "app",
    schema: "public",
    name: "events_2026_11",
    kind: "partitioned",
    kindIcon: "layers",
    kindLabel: "Partitioned table",
    subtitle: "public · Needs vacuum",
    hasProblem: true,
    rowEstimate: "≈ 318 M",
    sizeLabel: "186 GiB",
    indexLabel: "3",
    deadLabel: "24.8%",
  },
  {
    key: "app.sales.table.orders",
    database: "app",
    schema: "sales",
    name: "orders",
    kind: "table",
    kindIcon: "table",
    kindLabel: "Table",
    subtitle: "sales",
    hasProblem: false,
    rowEstimate: "≈ 24.6 M",
    sizeLabel: "14.2 GiB",
    indexLabel: "4",
    deadLabel: "1.4%",
  },
  {
    key: "app.billing.table.payments",
    database: "app",
    schema: "billing",
    name: "payments",
    kind: "table",
    kindIcon: "table",
    kindLabel: "Table",
    subtitle: "billing · Invalid index",
    hasProblem: true,
    rowEstimate: "≈ 19.8 M",
    sizeLabel: "9.4 GiB",
    indexLabel: "3",
    deadLabel: "2.1%",
  },
  {
    key: "app.auth.table.accounts",
    database: "app",
    schema: "auth",
    name: "accounts",
    kind: "table",
    kindIcon: "table",
    kindLabel: "Table",
    subtitle: "auth",
    hasProblem: false,
    rowEstimate: "≈ 1.18 M",
    sizeLabel: "640 MiB",
    indexLabel: "2",
    deadLabel: "0.8%",
  },
  {
    key: "app.sales.view.revenue_daily",
    database: "app",
    schema: "sales",
    name: "revenue_daily",
    kind: "view",
    kindIcon: "eye",
    kindLabel: "View",
    subtitle: "sales",
    hasProblem: false,
    rowEstimate: "—",
    sizeLabel: "—",
    indexLabel: "—",
    deadLabel: "—",
  },
  {
    key: "app.analytics.matview.orders_enriched",
    database: "app",
    schema: "analytics",
    name: "orders_enriched",
    kind: "matview",
    kindIcon: "bolt",
    kindLabel: "Materialized view",
    subtitle: "analytics",
    hasProblem: false,
    rowEstimate: "≈ 24.6 M",
    sizeLabel: "16.8 GiB",
    indexLabel: "2",
    deadLabel: "0.0%",
  },
  {
    key: "app.sales.sequence.orders_id_seq",
    database: "app",
    schema: "sales",
    name: "orders_id_seq",
    kind: "sequence",
    kindIcon: "history",
    kindLabel: "Sequence",
    subtitle: "sales",
    hasProblem: false,
    rowEstimate: "—",
    sizeLabel: "—",
    indexLabel: "—",
    deadLabel: "—",
  },
];

const COLUMNS = [
  {
    name: "id",
    type: "bigint",
    badges: ["Primary key"],
    examples: "48211 · 48212 · 48213",
    compression: "8 B · plain",
  },
  {
    name: "account_id",
    type: "bigint",
    badges: ["Not null"],
    examples: "1024 · 2048 · 3072",
    compression: "8 B · plain",
  },
  {
    name: "status",
    type: "text",
    badges: ["Not null"],
    examples: "paid · shipped · pending",
    compression: "7 B · extended",
  },
  {
    name: "amount",
    type: "numeric(18,2)",
    badges: ["Not null"],
    examples: "149.00 · 89.50 · 420.00",
    compression: "6 B · main",
  },
  {
    name: "created_at",
    type: "timestamptz",
    badges: ["Not null"],
    examples: "2026-11-27 13:45:00+00",
    compression: "8 B · plain",
  },
];

const PREVIEW_ROWS = [
  {
    id: 48211,
    account_id: 1024,
    status: "paid",
    amount: "149.00",
    created_at: "2026-11-27T13:45:00Z",
  },
  {
    id: 48212,
    account_id: 2048,
    status: "shipped",
    amount: "89.50",
    created_at: "2026-11-27T13:44:12Z",
  },
  {
    id: 48213,
    account_id: 3072,
    status: "pending",
    amount: "420.00",
    created_at: "2026-11-27T13:43:05Z",
  },
];

export default defineFixtures({
  params: {
    database: "app",
    schema: "sales",
    kind: "table",
    name: "orders",
    pid: "4121",
    id: "101",
  },
  resources: {
    "overview-metrics": () => ({
      connections: 176,
      connectionsNote: "of 200 allowed",
      connectionsShare: 0.88,
      cacheHitLabel: "96.4%",
      diskBytes: 512.2 * GiB,
      diskNote: "3 databases",
      oldestTxSince: null,
      oldestTxValue: "14m 12s",
      oldestTxNote: "checkout-api",
      oldestTxPath: "/queries/sessions/4121",
    }),
    "overview-issues": (shape) => ({
      title: "Issues",
      total: shape.rows ? 4 : 0,
      items: shape.rows
        ? [
            {
              id: "lock-4121",
              title: "6 sessions blocked by checkout-api",
              streak: 1,
              cause:
                "PID 4121 is idle in transaction and holds locks the others wait for.",
              detail: "In its transaction for 14m 12s",
              path: "/queries/sessions/4121",
              log: ["UPDATE sales.orders SET status = 'paid' WHERE id = $1"],
              history: [],
              record: { pid: "4121" },
            },
            {
              id: "slot-debezium_orders",
              title: "Inactive replication slot: debezium_orders",
              streak: 1,
              cause:
                "No consumer is reading it, and it keeps 41.7 GiB of WAL on disk.",
              detail: "logical slot · WAL status extended",
              path: "/replication",
              log: [],
              history: [],
              record: { name: "debezium_orders" },
            },
            {
              id: "archiver",
              title: "WAL archiving is failing",
              streak: 1284,
              cause: "archive_command failed for 000000010000002A00000071",
              detail: "1,284 failures",
              path: "/replication",
              log: [],
              history: [],
              record: {},
            },
          ]
        : [],
      all: { label: "See running queries", path: "/queries" },
      calm: {
        title: "Nothing is failing",
        text: "No blocked sessions, inactive slots, failed archiving, lagging replicas, invalid indexes or tables waiting for vacuum.",
        action: { label: "See running queries", path: "/queries" },
      },
    }),
    "longest-sessions": (shape) => ({
      empty: "No active queries.",
      items: emptyOr(
        shape,
        SESSIONS.filter((s) => s.stateLabel !== "Idle").map((s) => ({
          key: String(s.pid),
          path: `/queries/sessions/${s.pid}`,
          title: stretch(s.queryLine, shape),
          mono: true,
          detail: `${s.runningFor} · ${s.meta}`,
        })),
      ),
    }),
    "costliest-statements": (shape) => ({
      empty: "No recorded statements yet.",
      items: emptyOr(
        shape,
        STATEMENTS.map((s, idx) => ({
          key: s.id,
          path: `/queries/statements/${s.id}`,
          title: stretch(s.queryLine, shape),
          mono: true,
          detail: s.meta,
          figure: {
            text: s.totalTime,
            share: idx === 0 ? 1 : idx === 1 ? 0.57 : 0.26,
          },
        })),
      ),
    }),
    "sessions-page": (shape) =>
      paged(
        emptyOr(
          shape,
          SESSIONS.map((s) => ({
            ...s,
            queryLine: stretch(s.queryLine, shape),
          })),
        ),
        {
          supports: ["state", "user", "database"],
          choices: {
            user: [
              "app_rw",
              "worker",
              "owner",
              "bi_reader",
              "transformer",
              "app_ro",
            ],
            database: ["app"],
          },
          fixtureSearchFields: ["queryLine", "meta"],
        },
      ),
    "session-detail": () => ({
      pid: 4121,
      title: "Session 4121",
      facts: [
        { kind: "state", label: "Idle in transaction", tone: "unavailable" },
        { kind: "text", label: "checkout-api · app_rw · app" },
      ],
      query: "UPDATE sales.orders SET status = 'paid' WHERE id = $1",
      canCancel: true,
      tiles: [
        { label: "State", value: "Idle in transaction" },
        { label: "Running for", value: "14m 12s" },
        { label: "Wait", value: "Client: ClientRead" },
        { label: "Client", value: "10.4.5.171" },
      ],
    }),
    "session-blockers": () => [],
    "session-waiting": (shape) =>
      emptyOr(shape, [
        {
          pid: 4188,
          queryLine:
            "UPDATE sales.orders SET status = 'shipped' WHERE id = 48211",
          meta: "PID 4188 · fulfilment-worker · worker",
          runningFor: "11m 36s",
        },
      ]),
    "statements-page": (shape) =>
      paged(
        emptyOr(
          shape,
          STATEMENTS.map((s) => ({
            ...s,
            queryLine: stretch(s.queryLine, shape),
          })),
        ),
        {
          supports: ["sort"],
          fixtureSearchFields: ["queryLine"],
        },
      ),
    "statement-detail": () => ({
      id: "101",
      title: "Statement 101",
      query: STATEMENTS[0].queryLine,
      sqlPath: `/sql?sql=${encodeURIComponent(STATEMENTS[0].queryLine)}`,
      tiles: [
        { label: "Total time", value: "1h 12m" },
        { label: "Mean", value: "23.4 ms" },
        { label: "Calls", value: "184,210" },
        { label: "Rows", value: "3.68 M" },
        { label: "Cache hit", value: "98.2%" },
        { label: "Temp spilled", value: "0 B" },
      ],
    }),
    "catalog-page-items": (shape) =>
      paged(
        emptyOr(
          shape,
          CATALOG_ITEMS.map((item) => ({
            ...item,
            name: stretch(item.name, shape),
          })),
        ),
        {
          supports: ["kind", "schema", "sort"],
          choices: {
            schema: ["public", "sales", "billing", "auth", "analytics"],
          },
          fixtureSearchFields: ["name", "schema"],
          fixtureFilters: { kind: "kind", schema: "schema" },
        },
      ),
    "catalog-object": () => ({
      schema: "sales",
      kind: "table",
      name: "orders",
      definition:
        "CREATE TABLE sales.orders (\n  id bigint NOT NULL,\n  account_id bigint NOT NULL,\n  status text NOT NULL,\n  amount numeric(18,2) NOT NULL,\n  created_at timestamptz NOT NULL\n);",
      sequenceTiles: [
        { label: "Last value", value: "48,213" },
        { label: "Starts at", value: "1" },
        { label: "Step", value: "1" },
      ],
    }),
    "object-columns": (shape) => emptyOr(shape, COLUMNS),
    "object-indexes": (shape) =>
      emptyOr(shape, [
        {
          name: "orders_pkey",
          schema: "sales",
          primary: true,
          valid: true,
          tags: ["Primary key"],
          stateLabel: "Valid",
          stateTone: "healthy",
          sizeLabel: "612 MiB",
          scansLabel: "1.42 M",
          definition:
            "CREATE UNIQUE INDEX orders_pkey ON sales.orders USING btree (id)",
        },
        {
          name: "idx_orders_account_created",
          schema: "sales",
          primary: false,
          valid: true,
          tags: [],
          stateLabel: "Valid",
          stateTone: "healthy",
          sizeLabel: "890 MiB",
          scansLabel: "412 K",
          definition:
            "CREATE INDEX idx_orders_account_created ON sales.orders USING btree (account_id, created_at DESC)",
        },
      ]),
    "object-constraints": (shape) =>
      emptyOr(shape, [
        {
          name: "orders_pkey",
          type: "Primary key",
          definition: "PRIMARY KEY (id)",
        },
        {
          name: "orders_account_id_fkey",
          type: "Foreign key",
          definition: "FOREIGN KEY (account_id) REFERENCES auth.accounts(id)",
        },
      ]),
    "object-preview": (shape) => emptyOr(shape, PREVIEW_ROWS),
    "object-preview-columns": () =>
      COLUMNS.map((c) => ({ name: c.name, type: c.type })),
    "workbench-schema": (shape) => ({
      relations: emptyOr(shape, [
        {
          schema: "sales",
          name: stretch("orders", shape),
          kind: "table",
          qualified: '"sales"."orders"',
          columns: COLUMNS.map((c) => ({
            name: c.name,
            type: c.type,
            nullable: false,
          })),
        },
      ]),
    }),
    "analyze-available": () => ({ available: true }),
    "replication-replicas": (shape) =>
      emptyOr(shape, [
        {
          name: stretch("pg-replica-1", shape),
          client: "10.4.1.12",
          state: "streaming",
          stateTone: "healthy",
          sync: "sync",
          behindLabel: "410 KiB",
          lagLabel: "12 ms",
        },
        {
          name: stretch("pg-replica-2", shape),
          client: "10.4.1.13",
          state: "catchup",
          stateTone: "warning",
          sync: "async",
          behindLabel: "6.2 GiB",
          lagLabel: "12m 22s",
        },
      ]),
    "replication-slots": (shape) =>
      emptyOr(shape, [
        {
          name: stretch("pg_replica_1", shape),
          type: "physical",
          consumerLabel: "Connected",
          consumerTone: "healthy",
          retainedLabel: "410 KiB",
          status: "reserved",
          canDrop: false,
        },
        {
          name: stretch("debezium_orders", shape),
          type: "logical",
          consumerLabel: "None",
          consumerTone: "unavailable",
          retainedLabel: "41.7 GiB",
          status: "extended",
          canDrop: true,
        },
      ]),
    "replication-archiver": () => ({
      tiles: [
        { label: "WAL segments archived", value: "48.2 K" },
        { label: "Archive failures", value: "1,284" },
      ],
    }),
    "storage-summary": () => ({
      tiles: [
        { label: "All databases", value: "512.2 GiB" },
        { label: "Write-ahead log", value: "48.1 GiB" },
      ],
    }),
    "storage-databases": (shape) =>
      emptyOr(shape, [
        {
          name: stretch("app", shape),
          owner: "owner",
          sizeLabel: "412 GiB",
          connections: 168,
        },
        {
          name: stretch("analytics", shape),
          owner: "transformer",
          sizeLabel: "96 GiB",
          connections: 6,
        },
      ]),
    "storage-largest": (shape) =>
      emptyOr(shape, [
        {
          database: "app",
          schema: "public",
          kind: "partitioned",
          name: stretch("events_2026_11", shape),
          location: "app.public",
          sizeLabel: "186 GiB",
        },
        {
          database: "app",
          schema: "sales",
          kind: "table",
          name: stretch("orders", shape),
          location: "app.sales",
          sizeLabel: "14.2 GiB",
        },
      ]),
    "storage-unused-indexes": (shape) =>
      emptyOr(shape, [
        {
          database: "app",
          schema: "sales",
          table: "orders",
          name: stretch("idx_orders_legacy_note", shape),
          location: "sales.orders",
          sizeLabel: "412 MiB",
        },
      ]),
    "access-roles": (shape) =>
      emptyOr(shape, [
        {
          name: stretch("owner", shape),
          roleKind: "Can sign in",
          attributesLabel: "Create DB, Create role",
          memberLabel: "—",
          limitLabel: "None",
        },
        {
          name: stretch("app_rw", shape),
          roleKind: "Can sign in",
          attributesLabel: "—",
          memberLabel: "pg_read_all_data",
          limitLabel: "120",
        },
      ]),
    "extensions-page-items": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: stretch("pg_stat_statements", shape),
            description:
              "track planning and execution statistics of all SQL statements executed",
            status: "Installed",
            statusLabel: "Installed",
            statusTone: "healthy",
            version: "1.10",
            database: "app",
            canCreate: false,
            canDrop: true,
          },
          {
            name: stretch("pgvector", shape),
            description: "vector data type and ivfflat and hnsw access methods",
            status: "Available",
            statusLabel: "Available",
            statusTone: "muted",
            version: "",
            database: "",
            canCreate: true,
            canDrop: false,
          },
        ]),
        {
          supports: ["state"],
          fixtureSearchFields: ["name", "description"],
          fixtureFilters: { state: "status" },
        },
      ),
    "settings-page-items": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: stretch("max_connections", shape),
            description: "Sets the maximum number of concurrent connections.",
            value: "200",
            displayValue: "200",
            context: "postmaster",
            category: "Connections and Authentication",
          },
          {
            name: stretch("shared_buffers", shape),
            description:
              "Sets the number of shared memory buffers used by the server.",
            value: "16384",
            displayValue: "16384 8kB",
            context: "postmaster",
            category: "Resource Usage / Memory",
          },
          {
            name: stretch("work_mem", shape),
            description:
              "Sets the maximum memory to be used for query workspaces.",
            value: "65536",
            displayValue: "65536 kB",
            context: "user",
            category: "Resource Usage / Memory",
          },
        ]),
        {
          supports: ["category"],
          choices: {
            category: [
              "Connections and Authentication",
              "Resource Usage / Memory",
            ],
          },
          fixtureSearchFields: ["name", "description"],
          fixtureFilters: { category: "category" },
        },
      ),
  },
  actions: {
    "summarize-table": () => ({
      columns: [
        "column_name",
        "min",
        "max",
        "approx_unique",
        "null_percentage",
      ],
      rows: COLUMNS.map((c) => ({
        column_name: c.name,
        min: "1",
        max: "48213",
        approx_unique: "100",
        null_percentage: "0.00",
      })),
    }),
  },
});
