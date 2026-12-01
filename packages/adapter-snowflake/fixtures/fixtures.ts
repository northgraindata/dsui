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

const daysSeries = (days: number, base: number, wave: number) =>
  Array.from({ length: days }, (_, i) => ({
    time: Date.now() - (days - 1 - i) * 86_400_000,
    value: Math.round(base + Math.sin(i * 0.7) * wave + (i % 5) * 3),
  }));

export default defineFixtures({
  params: {
    key: "ANALYTICS.MARTS.FCT_ORDERS",
    name: "ETL_WH",
    queryId: "0f8fad5b-d9cb-469f-a165-70867728950e",
  },
  resources: {
    "home-failures": (shape) =>
      shape.failures === "none"
        ? {
            title: "Failing now",
            total: 0,
            items: [],
            calm: {
              title: "Nothing is failing",
              text: "No failing tasks, dynamic tables, pipes or streams, and no queued queries.",
              action: { label: "See queries", path: "/queries" },
            },
          }
        : {
            title: "Failing now",
            total: 2,
            all: { label: "See transformation", path: "/transformation" },
            calm: {
              title: "Nothing is failing",
              text: "No failing tasks, dynamic tables, pipes or streams, and no queued queries.",
              action: { label: "See queries", path: "/queries" },
            },
            items: [
              {
                id: "task:ANALYTICS.MARTS.BUILD_DAILY_ORDERS",
                title: stretch("BUILD_DAILY_ORDERS", shape),
                streak: 2,
                cause:
                  "SQL execution error: Numeric value 'N/A' is not recognized",
                detail: "ANALYTICS.MARTS · ETL_WH",
                at: ago(42),
                path: "/transformation/ANALYTICS.MARTS.BUILD_DAILY_ORDERS",
                log: [
                  "SQL execution error: Numeric value 'N/A' is not recognized",
                  "In statement at line 14: TO_NUMBER(RAW_AMOUNT)",
                ],
                history: [
                  {
                    label: "Succeeded",
                    tone: "healthy",
                    startedAt: ago(240),
                    durationMs: 42_000,
                  },
                  {
                    label: "Failed",
                    tone: "unavailable",
                    startedAt: ago(120),
                    durationMs: 11_000,
                  },
                  {
                    label: "Failed",
                    tone: "unavailable",
                    startedAt: ago(42),
                    durationMs: 9_000,
                  },
                ],
                record: { key: "ANALYTICS.MARTS.BUILD_DAILY_ORDERS" },
              },
              {
                id: "dt:ANALYTICS.MARTS.CUSTOMER_LTV",
                title: "CUSTOMER_LTV",
                streak: 1,
                cause: "Target lag exceeded: upstream table STG_PAYMENTS stale",
                detail: "ANALYTICS.MARTS · TRANSFORM_WH",
                at: ago(75),
                path: "/catalog/ANALYTICS.MARTS.CUSTOMER_LTV?tab=Refreshes",
                log: ["Target lag exceeded: upstream table STG_PAYMENTS stale"],
                history: [
                  {
                    label: "Succeeded",
                    tone: "healthy",
                    startedAt: ago(180),
                    durationMs: 18_000,
                  },
                  {
                    label: "Failed",
                    tone: "unavailable",
                    startedAt: ago(75),
                    durationMs: 4_000,
                  },
                ],
                record: { key: "ANALYTICS.MARTS.CUSTOMER_LTV" },
              },
            ],
          },
    "home-metrics": () => [
      {
        tiles: [
          { label: "Warehouses running", value: 2, detail: "of 4" },
          {
            label: "Queued queries",
            value: 2,
            detail: "waiting for a warehouse",
            tone: "warning",
          },
          {
            label: "Credits, 7 days",
            value: "412",
            detail: "up to 3 hours behind",
          },
          { label: "Storage", value: "1.8 TB", detail: "3 databases" },
        ],
      },
    ],
    "credits-by-day": () => daysSeries(30, 58, 18),
    "home-running-queries": (shape) => ({
      count: shape.rows ? 2 : 0,
      empty: "Nothing is running or queued right now.",
      items: emptyOr(shape, [
        {
          key: "0f8fad5b-d9cb-469f-a165-70867728950e",
          title:
            "SELECT c.SEGMENT, SUM(o.TOTAL_PRICE) FROM ANALYTICS.MARTS.FCT_ORDERS o GROUP BY 1",
          mono: true,
          detail: "Running 14s · ANNA · BI_WH",
          path: "/queries/0f8fad5b-d9cb-469f-a165-70867728950e",
        },
        {
          key: "9c12ab34-1102-4099-a011-002918273645",
          title:
            "MERGE INTO ANALYTICS.MARTS.FCT_ORDERS USING RAW.STRIPE.CHARGES",
          mono: true,
          detail: "Queued 8s · DBT_RUNNER · ETL_WH",
          path: "/queries/9c12ab34-1102-4099-a011-002918273645",
        },
      ]),
    }),
    "home-slowest-queries": (shape) => ({
      empty: "No completed queries recorded.",
      items: emptyOr(shape, [
        {
          key: "q-slow-1",
          title:
            "SELECT DATE_TRUNC('day', CREATED_AT), COUNT(*) FROM RAW.EVENTS.PAGEVIEWS GROUP BY 1",
          mono: true,
          detail: "ANNA · BI_WH",
          path: "/queries/0f8fad5b-d9cb-469f-a165-70867728950e",
          figure: { text: "48.2 s", share: 1 },
        },
        {
          key: "q-slow-2",
          title:
            "INSERT OVERWRITE INTO ANALYTICS.MARTS.DIM_CUSTOMERS SELECT * FROM STG_USERS",
          mono: true,
          detail: "DBT_RUNNER · ETL_WH",
          path: "/queries/0f8fad5b-d9cb-469f-a165-70867728950e",
          figure: { text: "29.6 s", share: 0.61 },
        },
      ]),
    }),
    "queries-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "0f8fad5b-d9cb-469f-a165-70867728950e",
            startedAt: ago(1),
            sql: stretch(
              "SELECT c.SEGMENT, SUM(o.TOTAL_PRICE) AS REVENUE FROM ANALYTICS.MARTS.FCT_ORDERS o GROUP BY 1",
              shape,
            ),
            detail: null,
            user: "ANNA",
            warehouse: "BI_WH",
            duration: "14.2 s",
            bytesScanned: 248_000_000,
            status: "Running",
            statusTone: "info",
            canCancel: true,
          },
          {
            id: "1b2c3d4e-0000-0000-0000-000000000002",
            startedAt: ago(18),
            sql: "INSERT INTO ANALYTICS.MARTS.BUILD_DAILY_ORDERS SELECT * FROM STG_ORDERS",
            detail: "Numeric value 'N/A' is not recognized",
            user: "DBT_RUNNER",
            warehouse: "ETL_WH",
            duration: "9.1 s",
            bytesScanned: 18_400_000,
            status: "Failed",
            statusTone: "unavailable",
            canCancel: false,
          },
          {
            id: "1b2c3d4e-0000-0000-0000-000000000003",
            startedAt: ago(45),
            sql: "SELECT COUNT(*) FROM ANALYTICS.MARTS.DIM_CUSTOMERS",
            detail: null,
            user: "MARCIN",
            warehouse: "DEV_WH",
            duration: "1.4 s",
            bytesScanned: 4_200_000,
            status: "Succeeded",
            statusTone: "healthy",
            canCancel: false,
          },
        ]),
        {
          counts: { show: { running: 1, failed: 1 } },
          choices: {
            user: ["ANNA", "DBT_RUNNER", "MARCIN"],
            warehouse: ["BI_WH", "DEV_WH", "ETL_WH"],
          },
          supports: ["show", "user", "warehouse"],
        },
      ),
    "query-detail": () => ({
      queryId: "0f8fad5b-d9cb-469f-a165-70867728950e",
      status: "SUCCESS",
      user: "ANNA",
      warehouse: "BI_WH",
      elapsed: "14.2 s",
      bytesScanned: 248_000_000,
      rowsProduced: 1420,
      errorMessage: null,
    }),
    "query-text": () => [
      {
        text: "SELECT c.SEGMENT, SUM(o.TOTAL_PRICE) AS REVENUE\nFROM ANALYTICS.MARTS.FCT_ORDERS o\nJOIN ANALYTICS.MARTS.DIM_CUSTOMERS c ON c.CUSTOMER_ID = o.CUSTOMER_ID\nGROUP BY 1\nORDER BY REVENUE DESC;",
      },
    ],
    "catalog-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "ANALYTICS.MARTS.FCT_ORDERS",
            database: "ANALYTICS",
            schema: "MARTS",
            name: stretch("FCT_ORDERS", shape),
            kind: "BASE TABLE",
            rowCount: 18_420_110,
          },
          {
            id: "ANALYTICS.MARTS.DIM_CUSTOMERS",
            database: "ANALYTICS",
            schema: "MARTS",
            name: "DIM_CUSTOMERS",
            kind: "BASE TABLE",
            rowCount: 412_900,
          },
          {
            id: "ANALYTICS.MARTS.REVENUE_BY_DAY",
            database: "ANALYTICS",
            schema: "MARTS",
            name: "REVENUE_BY_DAY",
            kind: "VIEW",
            rowCount: null,
          },
        ]),
        {
          choices: {
            database: ["ANALYTICS", "RAW", "SANDBOX"],
            schema: ["MARTS", "STAGING"],
            kind: ["BASE TABLE", "VIEW"],
          },
          supports: ["database", "schema", "kind"],
        },
      ),
    "relation-details": () => ({
      kind: "BASE TABLE",
      owner: "DATA_ENGINEER",
      rowCount: 18_420_110,
      bytes: 942_000_000,
      clusteringKey: "LINEAR(ORDER_DATE)",
      retentionDays: 14,
      createdOn: ago(43_200),
      lastAltered: ago(95),
      comment: "Completed customer orders",
    }),
    "relation-ddl": () => [
      {
        ddl: "CREATE OR REPLACE TABLE ANALYTICS.MARTS.FCT_ORDERS (\n  ORDER_ID NUMBER(38,0),\n  CUSTOMER_ID NUMBER(38,0),\n  ORDER_DATE DATE,\n  TOTAL_PRICE NUMBER(12,2),\n  STATUS VARCHAR(32)\n)\nCLUSTER BY (ORDER_DATE);",
      },
    ],
    columns: () => [
      {
        name: "ORDER_ID",
        position: 1,
        type: "NUMBER(38,0)",
        nullable: false,
        defaultValue: null,
      },
      {
        name: "CUSTOMER_ID",
        position: 2,
        type: "NUMBER(38,0)",
        nullable: false,
        defaultValue: null,
      },
      {
        name: "ORDER_DATE",
        position: 3,
        type: "DATE",
        nullable: false,
        defaultValue: null,
      },
      {
        name: "TOTAL_PRICE",
        position: 4,
        type: "NUMBER(12,2)",
        nullable: true,
        defaultValue: null,
      },
      {
        name: "STATUS",
        position: 5,
        type: "VARCHAR(32)",
        nullable: true,
        defaultValue: null,
      },
    ],
    "preview-rows": () => [
      {
        ORDER_ID: 10041,
        CUSTOMER_ID: 812,
        ORDER_DATE: "2026-11-30",
        TOTAL_PRICE: 149.5,
        STATUS: "PAID",
      },
      {
        ORDER_ID: 10042,
        CUSTOMER_ID: 944,
        ORDER_DATE: "2026-11-30",
        TOTAL_PRICE: 84.0,
        STATUS: "PAID",
      },
    ],
    "copy-history-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "RAW.STRIPE.CHARGES",
            at: ago(14),
            file: stretch("2026/11/30/charges_1400.parquet", shape),
            error: null,
            table: "RAW.STRIPE.CHARGES",
            source: "STRIPE_CHARGES_PIPE",
            rows: 12_450,
            status: "Loaded",
            statusTone: "healthy",
          },
          {
            id: "RAW.EVENTS.CLICKS",
            at: ago(62),
            file: "2026/11/30/clicks_corrupt.json.gz",
            error: "Error parsing JSON: unexpected EOF at line 412",
            table: "RAW.EVENTS.CLICKS",
            source: "COPY INTO",
            rows: null,
            status: "Load failed",
            statusTone: "unavailable",
          },
        ]),
        {
          counts: { show: { failed: 1 } },
          choices: { table: ["RAW.EVENTS.CLICKS", "RAW.STRIPE.CHARGES"] },
          supports: ["show", "table"],
        },
      ),
    "pipes-list": (shape) =>
      emptyOr(shape, [
        {
          id: "RAW.STRIPE.CHARGES",
          key: "RAW.STRIPE.STRIPE_CHARGES_PIPE",
          source: "From @RAW.STRIPE.S3_INGEST into RAW.STRIPE.CHARGES",
          stateLabel: "Running",
          stateTone: "healthy",
          pending: 0,
          canResume: false,
          canPause: true,
        },
        {
          id: "RAW.EVENTS.CLICKS",
          key: "RAW.EVENTS.CLICKS_PIPE",
          source: "From @RAW.EVENTS.KAFKA_STAGE into RAW.EVENTS.CLICKS",
          stateLabel: "Paused",
          stateTone: "muted",
          pending: 18,
          canResume: true,
          canPause: false,
        },
      ]),
    "tasks-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            id: "ANALYTICS.MARTS.BUILD_DAILY_ORDERS",
            key: "ANALYTICS.MARTS.BUILD_DAILY_ORDERS",
            name: stretch("BUILD_DAILY_ORDERS", shape),
            detail: "MARTS · 0 * * * * UTC",
            error: "Numeric value 'N/A' is not recognized",
            state: "Suspended after failures",
            stateTone: "unavailable",
            last: ago(42),
            canResume: true,
            canSuspend: false,
            history: [
              { tone: "healthy", label: "SUCCEEDED" },
              { tone: "unavailable", label: "FAILED" },
              { tone: "unavailable", label: "FAILED" },
            ],
          },
          {
            id: "ANALYTICS.MARTS.REFRESH_CUSTOMERS",
            key: "ANALYTICS.MARTS.REFRESH_CUSTOMERS",
            name: "REFRESH_CUSTOMERS",
            detail: "MARTS · After BUILD_DAILY_ORDERS",
            error: null,
            state: "Scheduled",
            stateTone: "healthy",
            last: ago(15),
            canResume: false,
            canSuspend: true,
            history: [
              { tone: "healthy", label: "SUCCEEDED" },
              { tone: "healthy", label: "SUCCEEDED" },
              { tone: "healthy", label: "SUCCEEDED" },
            ],
          },
        ]),
        {
          choices: { graph: ["BUILD_DAILY_ORDERS"] },
          supports: ["graph"],
        },
      ),
    "task-detail": () => ({
      key: "ANALYTICS.MARTS.BUILD_DAILY_ORDERS",
      name: "BUILD_DAILY_ORDERS",
      stateLabel: "Suspended after failures",
      last: ago(42),
      triggerValue: "0 * * * * UTC",
      warehouse: "ETL_WH",
      error: "SQL execution error: Numeric value 'N/A' is not recognized",
      sql: "MERGE INTO ANALYTICS.MARTS.FCT_ORDERS USING STG_ORDERS ON ...",
    }),
    "task-sql": () => [
      {
        sql: "MERGE INTO ANALYTICS.MARTS.FCT_ORDERS USING STG_ORDERS ON ...",
      },
    ],
    "dynamic-tables-list": (shape) =>
      emptyOr(shape, [
        {
          id: "ANALYTICS.MARTS.CUSTOMER_LTV",
          key: "ANALYTICS.MARTS.CUSTOMER_LTV",
          name: "CUSTOMER_LTV",
          detail: "ANALYTICS.MARTS · target lag 15 minutes",
          stateLabel: "Failed",
          stateTone: "unavailable",
          last: ago(75),
          history: [
            { tone: "healthy", label: "Succeeded" },
            { tone: "unavailable", label: "Failed" },
          ],
        },
      ]),
    "workbench-schema": () => ({
      database: "ANALYTICS",
      relations: [
        {
          schema: "ANALYTICS.MARTS",
          name: "FCT_ORDERS",
          kind: "table",
          qualified: '"ANALYTICS"."MARTS"."FCT_ORDERS"',
          columns: [
            { name: "ORDER_ID", type: "NUMBER(38,0)", nullable: false },
            { name: "CUSTOMER_ID", type: "NUMBER(38,0)", nullable: false },
            { name: "TOTAL_PRICE", type: "NUMBER(12,2)", nullable: true },
          ],
        },
      ],
    }),
    "warehouses-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: "BI_WH",
            detail: "Medium · up to 3 clusters",
            state: "Queueing",
            stateTone: "warning",
            running: 8,
            queued: 2,
            autoSuspend: "5m",
            canResume: false,
            canSuspend: true,
          },
          {
            name: "ETL_WH",
            detail: "Large",
            state: "Running",
            stateTone: "healthy",
            running: 3,
            queued: "—",
            autoSuspend: "2m",
            canResume: false,
            canSuspend: true,
          },
          {
            name: "DEV_WH",
            detail: "X-Small",
            state: "Suspended",
            stateTone: "muted",
            running: "—",
            queued: "—",
            autoSuspend: "1m",
            canResume: true,
            canSuspend: false,
          },
        ]),
        {
          choices: { size: ["X-Small", "Medium", "Large"] },
          supports: ["size"],
        },
      ),
    warehouses: () => [
      { name: "BI_WH", size: "Medium", state: "STARTED" },
      { name: "ETL_WH", size: "Large", state: "STARTED" },
      { name: "DEV_WH", size: "X-Small", state: "SUSPENDED" },
    ],
    "warehouse-detail": () => ({
      name: "ETL_WH",
      state: "STARTED",
      size: "Large",
      running: 3,
      queued: 0,
      autoSuspend: 120,
    }),
    "warehouse-load": () => daysSeries(24, 3, 2),
    "compute-pools-list": (shape) =>
      emptyOr(shape, [
        {
          name: "ML_GPU_POOL",
          family: "GPU_NV_S",
          stateLabel: "Active",
          stateTone: "healthy",
          nodes: "2 active, 0 idle",
          limits: "1 to 4 allowed",
          autoSuspendLabel: "600s",
          canResume: false,
          canSuspend: true,
        },
      ]),
    "resource-monitors-list": (shape) =>
      emptyOr(shape, [
        {
          name: "MONTHLY_ACCOUNT_LIMIT",
          scope: "Account",
          usageLabel: "1,420 of 2,000 · monthly",
          triggers: "At 75%: notify · At 95%: notify · At 100%: suspend",
        },
      ]),
    "credits-by-warehouse": () => [
      { warehouse: "ETL_WH", credits: 842.5 },
      { warehouse: "BI_WH", credits: 510.2 },
      { warehouse: "DEV_WH", credits: 67.3 },
    ],
    "storage-by-database": () => [
      { database: "ANALYTICS", storageGb: 1120.4, failsafeGb: 184.2 },
      { database: "RAW", storageGb: 690.1, failsafeGb: 92.0 },
    ],
    "users-page": (shape) =>
      paged(
        emptyOr(shape, [
          {
            name: "ANNA",
            kind: "Person",
            role: "ANALYST",
            mfa: "Enrolled",
            lastLogin: ago(25),
            state: "Enabled",
            stateTone: "healthy",
          },
          {
            name: "DBT_RUNNER",
            kind: "Service",
            role: "TRANSFORMER",
            mfa: "Not enrolled",
            lastLogin: ago(8),
            state: "Enabled",
            stateTone: "healthy",
          },
        ]),
        {
          choices: {
            role: ["ANALYST", "TRANSFORMER"],
            kind: ["Person", "Service"],
          },
          supports: ["role", "kind"],
        },
      ),
    "roles-list": () => [
      {
        name: "ACCOUNTADMIN",
        comment: "Account administrator",
        assignedToUsers: 2,
      },
      {
        name: "TRANSFORMER",
        comment: "dbt & transformation jobs",
        assignedToUsers: 4,
      },
      { name: "ANALYST", comment: "Read-only analytics", assignedToUsers: 18 },
    ],
    "parameters-list": () => [
      {
        key: "STATEMENT_TIMEOUT_IN_SECONDS",
        value: "172800",
        defaultValue: "172800",
        level: "ACCOUNT",
        description:
          "Maximum time a statement runs before Snowflake cancels it.",
      },
      {
        key: "DATA_RETENTION_TIME_IN_DAYS",
        value: "14",
        defaultValue: "1",
        level: "ACCOUNT",
        description: "Default Time Travel retention period for new tables.",
      },
    ],
  },
});
