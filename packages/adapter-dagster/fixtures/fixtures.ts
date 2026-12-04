import { defineFixtures, type Shape } from "../../ui-fixtures/src";

const stretch = (text: string, shape: Shape) =>
  shape.longText ? `${text}_${"x".repeat(42)}` : text;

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

const ago = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const recentHistory = [
  {
    label: "Success",
    tone: "healthy",
    startedAt: ago(360),
    durationMs: 84_000,
  },
  {
    label: "Success",
    tone: "healthy",
    startedAt: ago(300),
    durationMs: 91_000,
  },
  {
    label: "Failure",
    tone: "unavailable",
    startedAt: ago(240),
    durationMs: 42_000,
  },
  {
    label: "Success",
    tone: "healthy",
    startedAt: ago(180),
    durationMs: 79_000,
  },
  {
    label: "Success",
    tone: "healthy",
    startedAt: ago(120),
    durationMs: 88_000,
  },
  {
    label: "Failure",
    tone: "unavailable",
    startedAt: ago(45),
    durationMs: 31_000,
  },
];

export default defineFixtures({
  params: {
    id: "core/fct_invoices",
    repositoryLocationName: "core",
    repositoryName: "__repository__",
    name: "dbt_core_build",
    runId: "7f3c1a2e",
  },
  resources: {
    "failing-runs-count": () => 2,
    "failing-automation-count": () => 1,
    "broken-locations-count": () => 1,
    "home-health": () => [
      {
        facts: [
          {
            kind: "health",
            label: "scheduler",
            tone: "healthy",
            path: "/deployment?tab=Daemons",
          },
          {
            kind: "health",
            label: "sensor",
            tone: "healthy",
            path: "/deployment?tab=Daemons",
          },
          {
            kind: "health",
            label: "backfill",
            tone: "healthy",
            path: "/deployment?tab=Daemons",
          },
          {
            kind: "health",
            label: "Code locations 3 of 4",
            tone: "unavailable",
            path: "/deployment",
          },
        ],
      },
    ],
    "home-failures": (shape) => ({
      title: "Failing now · 2",
      total: shape.rows ? 2 : 0,
      items: emptyOr(shape, [
        {
          id: "7f3c1a2e",
          title: stretch("dbt_core_build", shape),
          streak: 2,
          cause: 'SQL compilation error: invalid identifier "INVOICE_TAX_RATE"',
          detail: "step fct_invoices",
          at: ago(45),
          path: "/runs/7f3c1a2e",
          log: [
            "10:15:02  INFO  Running dbt model core.fct_invoices",
            '10:15:33  ERROR  000904 (42000): SQL compilation error: invalid identifier "INVOICE_TAX_RATE"',
          ],
          history: recentHistory,
          record: { runId: "7f3c1a2e" },
        },
        {
          id: "9a12b401",
          title: "ml_churn_scoring",
          streak: 1,
          cause: "Upstream asset core/fct_invoices failed materialization",
          detail: "step churn_scores",
          at: ago(95),
          path: "/runs/9a12b401",
          log: ["09:25:10  ERROR  Missing upstream partition 2026-11-30"],
          history: recentHistory.slice(0, 5),
          record: { runId: "9a12b401" },
        },
      ]),
      calm: {
        title: "Nothing is failing",
        text: "All code locations are loaded. No job's latest run failed, and every asset check passed.",
        action: { label: "See past runs", path: "/runs" },
      },
    }),
    "home-hours": () => ({
      hours: Array.from({ length: 24 }, (_, i) => ({
        at: new Date(Date.now() - (23 - i) * 3_600_000).toISOString(),
        succeeded: (i * 3 + 2) % 7,
        failed: i === 22 || i === 18 ? 1 : 0,
      })),
    }),
    "home-timeline": (shape) => ({
      total24h: shape.rows ? 14 : 0,
      failed24h: shape.rows ? 2 : 0,
      runs: emptyOr(shape, [
        {
          id: "7f3c1a2e",
          job: stretch("dbt_core_build", shape),
          status: "FAILURE",
          tone: "unavailable",
          label: "Failure",
          startMs: Date.now() - 45 * 60_000,
          endMs: Date.now() - 44 * 60_000,
          jobPath: "/jobs/core/__repository__/dbt_core_build",
        },
        {
          id: "a4d9c012",
          job: "analytics_daily_sync",
          status: "STARTED",
          tone: "info",
          label: "Running",
          startMs: Date.now() - 12 * 60_000,
          endMs: null,
          jobPath: "/jobs/analytics/__repository__/analytics_daily_sync",
        },
        {
          id: "c104e88a",
          job: "partner_ingest",
          status: "SUCCESS",
          tone: "healthy",
          label: "Success",
          startMs: Date.now() - 130 * 60_000,
          endMs: Date.now() - 127 * 60_000,
          jobPath: "/jobs/core/__repository__/partner_ingest",
        },
      ]),
      schedules: emptyOr(shape, [
        { job: "dbt_core_build", nextMs: Date.now() + 25 * 60_000 },
      ]),
    }),
    "home-running": (shape) => ({
      count: shape.rows ? 2 : 0,
      empty: "No run is in progress.",
      items: emptyOr(shape, [
        {
          key: "a4d9c012",
          title: stretch("analytics_daily_sync", shape),
          pill: { label: "Running", tone: "info" },
          since: ago(4),
          detail: "4m 12s",
          path: "/runs/a4d9c012",
        },
        {
          key: "b8e2f110",
          title: "warehouse_maintenance",
          pill: { label: "Queued", tone: "queued" },
          detail: "Queued",
          path: "/runs/b8e2f110",
        },
      ]),
    }),
    "home-assets": () => ({
      count: 18,
      empty: "No assets defined.",
      items: [
        {
          key: "failed",
          title: "Failed",
          pill: { label: "2", tone: "unavailable" },
          figure: { text: "2", share: 2 / 18 },
          path: "/assets?state=failed",
        },
        {
          key: "stale",
          title: "Stale",
          pill: { label: "3", tone: "warning" },
          figure: { text: "3", share: 3 / 18 },
          path: "/assets?state=stale",
        },
        {
          key: "never",
          title: "Never materialized",
          pill: { label: "1", tone: "muted" },
          figure: { text: "1", share: 1 / 18 },
          path: "/assets?state=never",
        },
        {
          key: "materializing",
          title: "Materializing",
          pill: { label: "1", tone: "info" },
          figure: { text: "1", share: 1 / 18 },
          path: "/assets?state=materializing",
        },
        {
          key: "fresh",
          title: "Materialized",
          pill: { label: "11", tone: "healthy" },
          figure: { text: "11", share: 11 / 18 },
          path: "/assets?state=fresh",
        },
      ],
    }),
    "home-pools": (shape) => ({
      empty: "No concurrency limits configured.",
      items: emptyOr(shape, [
        {
          key: "snowflake",
          title: "snowflake",
          mono: true,
          detail: "2 waiting",
          meter: { value: 4, max: 4 },
          path: "/deployment?tab=Concurrency",
        },
        {
          key: "dbt",
          title: "dbt",
          mono: true,
          meter: { value: 2, max: 6 },
          path: "/deployment?tab=Concurrency",
        },
      ]),
    }),
    "runs-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            runId: "7f3c1a2e",
            shortId: "7f3c1a2e",
            jobName: stretch("dbt_core_build", shape),
            status: "FAILURE",
            statusLabel: "Failure",
            statusTone: "unavailable",
            startedAt: ago(45),
            duration: "31s",
          },
          {
            runId: "a4d9c012",
            shortId: "a4d9c012",
            jobName: "analytics_daily_sync",
            status: "STARTED",
            statusLabel: "Running",
            statusTone: "info",
            startedAt: ago(4),
            duration: { since: ago(4), active: true, label: "4m" },
          },
          {
            runId: "b8e2f110",
            shortId: "b8e2f110",
            jobName: "warehouse_maintenance",
            status: "QUEUED",
            statusLabel: "Queued",
            statusTone: "queued",
            startedAt: null,
            duration: "—",
          },
          {
            runId: "c104e88a",
            shortId: "c104e88a",
            jobName: "partner_ingest",
            status: "SUCCESS",
            statusLabel: "Success",
            statusTone: "healthy",
            startedAt: ago(130),
            duration: "1m 48s",
          },
        ]),
        {
          counts: { state: { running: 1, failed: 1, queued: 1, success: 1 } },
          supports: ["state", "range"],
        },
      ),
    "backfills-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "hrtmwzka",
            assets: stretch("core/fct_invoices, core/fct_orders", shape),
            partitions: 30,
            status: "REQUESTED",
            statusLabel: "Requested",
            statusTone: "info",
            cancelable: true,
            createdAt: ago(180),
          },
          {
            id: "p29kLm01",
            assets: "ml/churn_scores",
            partitions: 14,
            status: "COMPLETED",
            statusLabel: "Completed",
            statusTone: "healthy",
            cancelable: false,
            createdAt: ago(1440),
          },
        ]),
        {
          choices: { status: ["COMPLETED", "REQUESTED"] },
          supports: ["status"],
        },
      ),
    "assets-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "core/fct_invoices",
            name: stretch("fct_invoices", shape),
            group: "core",
            kinds: ["dbt", "snowflake"],
            kindBadges: [
              { value: "dbt", label: "dbt", color: "#FF694B" },
              { value: "snowflake", label: "Snowflake", color: "#29B5E8" },
            ],
            status: "Failed",
            statusTone: "unavailable",
            materializedAt: ago(180),
            checks: "1 failing",
            checksTone: "unavailable",
            partitions: "—",
            owners: "data-platform",
            materializable: true,
          },
          {
            id: "analytics/orders",
            name: "orders",
            group: "analytics",
            kinds: ["duckdb", "parquet"],
            kindBadges: [
              { value: "duckdb", label: "DuckDB", color: "#FFF000" },
              { value: "parquet", label: "Parquet", color: "#50ABF1" },
            ],
            status: "Materialized",
            statusTone: "healthy",
            materializedAt: ago(35),
            checks: "3 passed",
            checksTone: "healthy",
            partitions: "—",
            owners: "analytics-eng",
            materializable: true,
          },
          {
            id: "ml/churn_scores",
            name: "churn_scores",
            group: "ml",
            kinds: ["python", "snowflake"],
            kindBadges: [
              { value: "python", label: "Python", color: "#3776AB" },
              { value: "snowflake", label: "Snowflake", color: "#29B5E8" },
            ],
            status: "Stale",
            statusTone: "warning",
            materializedAt: ago(720),
            checks: "2 passed",
            checksTone: "healthy",
            partitions: "Partitioned",
            owners: "ml-team",
            materializable: true,
          },
        ]),
        {
          counts: {
            state: {
              failed: 1,
              checks: 1,
              stale: 1,
              never: 0,
              materializing: 0,
              fresh: 1,
            },
          },
          choices: {
            group: ["analytics", "core", "ml"],
            kind: ["dbt", "duckdb", "parquet", "python", "snowflake"],
            location: ["analytics", "core", "ml"],
            owner: ["analytics-eng", "data-platform", "ml-team"],
          },
          supports: ["state", "group", "kind", "location", "owner"],
        },
      ),
    "jobs-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: stretch("dbt_core_build", shape),
            description: "Builds core dbt models and runs schema tests",
            repositoryLocationName: "core",
            repositoryName: "__repository__",
            triggeredBy: "0 * * * *",
            latestAt: ago(45),
            latestStatus: "Failure",
            latestTone: "unavailable",
            history: recentHistory,
          },
          {
            name: "analytics_daily_sync",
            description: "Syncs daily warehouse tables to DuckDB",
            repositoryLocationName: "analytics",
            repositoryName: "__repository__",
            triggeredBy: "partner_files_sensor",
            latestAt: ago(4),
            latestStatus: "Running",
            latestTone: "info",
            history: recentHistory.slice(0, 5),
          },
        ]),
        {
          choices: { location: ["analytics", "core", "ml"] },
          supports: ["location"],
        },
      ),
    "automation-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            kind: "schedule",
            name: stretch("hourly_core_dbt", shape),
            target: "dbt_core_build",
            detail: "0 * * * *",
            running: true,
            stateId: "sched-1",
            repositoryLocationName: "core",
            repositoryName: "__repository__",
            statusLabel: "Running",
            statusTone: "healthy",
            lastTickAt: ago(45),
            lastTickStatus: "SUCCESS",
            nextTickAt: new Date(Date.now() + 900_000).toISOString(),
          },
          {
            kind: "sensor",
            name: "partner_files_sensor",
            target: "partner_ingest",
            detail: "S3_KEY",
            running: true,
            stateId: "sens-1",
            repositoryLocationName: "analytics",
            repositoryName: "__repository__",
            statusLabel: "Running",
            statusTone: "healthy",
            lastTickAt: ago(2),
            lastTickStatus: "FAILURE",
            nextTickAt: null,
          },
        ]),
        {
          counts: { kind: { schedule: 1, sensor: 1 } },
          choices: {
            state: ["running", "stopped", "failing"],
            location: ["analytics", "core"],
          },
          supports: ["kind", "state", "location"],
        },
      ),
    "code-locations": (shape) =>
      emptyOr(shape, [
        {
          name: "marketing",
          status: "Failed to load",
          tone: "unavailable",
          updatedAt: ago(12),
          definitions: "—",
          error: "ModuleNotFoundError: No module named 'hubspot_sync'",
        },
        {
          name: stretch("core", shape),
          status: "Loaded",
          tone: "healthy",
          updatedAt: ago(120),
          definitions: "14 assets · 3 jobs · 2 automation",
          error: "",
        },
        {
          name: "analytics",
          status: "Loaded",
          tone: "healthy",
          updatedAt: ago(120),
          definitions: "9 assets · 2 jobs · 1 automation",
          error: "",
        },
      ]),
    daemons: (shape) =>
      emptyOr(shape, [
        {
          daemonType: "SCHEDULER",
          status: "Running",
          tone: "healthy",
          lastHeartbeat: ago(1),
        },
        {
          daemonType: "SENSOR",
          status: "Running",
          tone: "healthy",
          lastHeartbeat: ago(1),
        },
        {
          daemonType: "BACKFILL",
          status: "Running",
          tone: "healthy",
          lastHeartbeat: ago(1),
        },
      ]),
    concurrency: (shape) =>
      emptyOr(shape, [
        {
          id: "snowflake",
          name: "snowflake",
          used: 4,
          limit: 4,
          queued: 2,
          detail: "4 of 4 slots used · 2 waiting",
        },
        {
          id: "dbt",
          name: "dbt",
          used: 2,
          limit: 6,
          queued: 0,
          detail: "2 of 6 slots used",
        },
      ]),
  },
});
