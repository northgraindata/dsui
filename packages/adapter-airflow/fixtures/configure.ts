import type { AdapterFixtures } from "../../ui-fixtures/src";
import { brandLogos } from "../src/brands";
import { assetGlyph } from "../src/resources/assets";
import { connectionTypeName } from "../src/resources/configure";

type FixtureResource = NonNullable<AdapterFixtures["resources"]>[string];

const LONG =
  "_with_an_unusually_long_identifier_that_never_offers_a_natural_wrapping_point";

const CONNECTIONS = [
  [
    "analytics_warehouse",
    "snowflake",
    "acme-eu.snowflakecomputing.com",
    null,
    "ANALYTICS",
    "airflow",
    "Main warehouse",
  ],
  [
    "billing_db",
    "postgres",
    "billing.internal",
    5432,
    "billing",
    "readonly",
    "Billing replica",
  ],
  ["raw_bucket", "s3", "", null, "", "", "Landing zone"],
  [
    "events_clickhouse",
    "clickhouse",
    "clickhouse.internal",
    8123,
    "events",
    "ingest",
    "Product events",
  ],
  ["slack_alerts", "slack", "", null, "", "", "Failure notices"],
  [
    "partner_sftp",
    "sftp",
    "files.partner.example",
    22,
    "",
    "dsui",
    "Partner exports",
  ],
] as const;

const connections: FixtureResource = ({ rows, longText }) => {
  const items = Array.from({ length: rows }, (_, index) => {
    const [id, type, host, port, schema, login, description] = CONNECTIONS[
      index % CONNECTIONS.length
    ] as (typeof CONNECTIONS)[number];
    const suffix = index < CONNECTIONS.length ? "" : `_${index}`;
    return {
      connectionId: `${id}${suffix}${longText ? LONG : ""}`,
      connectionType: type,
      typeName: connectionTypeName(type),
      logo: brandLogos[type] ?? "",
      host,
      port,
      schema,
      login,
      description,
      target: host
        ? `${host}${port ? `:${port}` : ""}${schema ? ` / ${schema}` : ""}`
        : "",
    };
  });
  return {
    items,
    total: items.length,
    choices: {
      type: [...new Set(CONNECTIONS.map(([, type]) => type))].map((value) => ({
        value,
        label: connectionTypeName(value),
        image: brandLogos[value],
      })),
    },
  };
};

const VARIABLES = [
  ["environment", "Which deployment this is"],
  ["alert_channels", "Where failures are announced"],
  ["backfill_days", "How far a backfill reaches"],
  ["dbt_target", "Target the dbt tasks build"],
  ["warehouse_password", "Read by the load tasks"],
] as const;

const variables: FixtureResource = ({ rows, longText }) => {
  const items = Array.from({ length: rows }, (_, index) => {
    const [key, description] = VARIABLES[
      index % VARIABLES.length
    ] as (typeof VARIABLES)[number];
    return {
      key: `${key}${index < VARIABLES.length ? "" : `_${index}`}${longText ? LONG : ""}`,
      description,
    };
  });
  return { items, total: items.length };
};

const POOLS = [
  ["default_pool", "Default pool", 128, 14, 0],
  ["warehouse", "Queries against the warehouse", 16, 11, 0],
  ["dbt", "dbt model builds", 8, 8, 5],
  ["partner_api", "Calls the partner rate-limits", 4, 1, 0],
] as const;

const pools: FixtureResource = ({ rows, longText }) => ({
  items: POOLS.slice(0, rows).map(
    ([name, description, slots, running, waiting]) => ({
      name: `${name}${longText ? LONG : ""}`,
      description: longText ? `${description}${LONG}` : description,
      slots,
      running,
      waiting,
    }),
  ),
});

const EVENTS = [
  ["airflow", "success", "daily_revenue", "publish_dashboard"],
  ["anna", "trigger_dag_run", "daily_revenue", ""],
  ["airflow", "failed", "partner_sync", "fetch_files"],
  ["airflow", "running", "events_rollup", "rollup_hourly"],
  ["marek", "paused", "legacy_export", ""],
  ["anna", "clear", "partner_sync", "fetch_files"],
] as const;

const TONES: Record<string, string> = {
  success: "healthy",
  failed: "unavailable",
  running: "info",
};

const activity: FixtureResource = ({ rows, longText }) => {
  const items = Array.from({ length: rows }, (_, index) => {
    const [owner, event, dagId, taskId] = EVENTS[
      index % EVENTS.length
    ] as (typeof EVENTS)[number];
    return {
      eventLogId: String(1000 - index),
      // Nine to a day, so the list spans several days.
      timestamp: new Date(
        Date.UTC(2026, 0, 15 - Math.floor(index / 9), 14, 55 - index * 3),
      ).toISOString(),
      owner,
      initials: owner === "airflow" ? "" : owner,
      event,
      tone: TONES[event] ?? "",
      dagId: `${dagId}${longText ? LONG : ""}`,
      taskId: `${taskId}${longText && taskId ? LONG : ""}`,
    };
  });
  const total = items.length;
  const people = Math.round(total / 2);
  return {
    items,
    total,
    counts: { who: { "": total, people, airflow: total - people } },
    choices: {
      event: [...new Set(EVENTS.map(([, event]) => event))].sort(),
      user: ["airflow", "anna", "marek"],
    },
  };
};

const ASSETS = [
  [
    "customers",
    "postgres://warehouse/analytics/customers",
    "core",
    "sync_customers",
    2,
  ],
  [
    "fct_revenue",
    "snowflake://acme/ANALYTICS/FCT_REVENUE",
    "marts",
    "daily_revenue",
    1,
  ],
  ["raw_orders", "s3://acme-raw/orders/", "raw", "ingest_orders", 1],
  ["partner_feed", "https://files.partner.example/feed", "raw", "", 0],
] as const;

const assetList: FixtureResource = ({ rows, longText }) => {
  const items = Array.from({ length: rows }, (_, index) => {
    const [name, uri, group, writer, scheduled] = ASSETS[
      index % ASSETS.length
    ] as (typeof ASSETS)[number];
    return {
      assetId: index + 1,
      name: `${name}${index < ASSETS.length ? "" : `_${index}`}${longText ? LONG : ""}`,
      uri: `${uri}${longText ? LONG : ""}`,
      group,
      glyph: assetGlyph(uri),
      writtenBy: writer,
      schedules: scheduled ? `${scheduled} DAG${scheduled > 1 ? "s" : ""}` : "",
      lastEventAt: writer ? "2026-01-15T05:22:00Z" : "",
      lastEventNote: writer ? "" : "No events yet",
    };
  });
  return {
    items,
    total: items.length,
    choices: { group: ["core", "marts", "raw"] },
  };
};

const assetHeader: FixtureResource = ({ rows, longText }) =>
  Array.from({ length: Math.min(rows, 1) }, () => ({
    name: `fct_revenue${longText ? LONG : ""}`,
    uri: `snowflake://acme/ANALYTICS/FCT_REVENUE${longText ? LONG : ""}`,
    facts: [
      {
        kind: "text",
        icon: "clock",
        label: "Last event",
        at: "2026-01-15T05:22:00Z",
      },
      { kind: "tag", label: "marts" },
    ],
  }));

const assetLineage: FixtureResource = ({ longText }) => ({
  subject: {
    name: `fct_revenue${longText ? LONG : ""}`,
    detail: "this asset",
    icon: "database",
  },
  upstream: {
    empty: "No task writes it",
    items: [
      {
        name: `daily_revenue${longText ? LONG : ""}`,
        detail: "Latest run failed",
        tone: "unavailable",
        path: "/dags/daily_revenue",
      },
    ],
  },
  downstream: {
    empty: "No DAG waits for it",
    items: [
      {
        name: "publish_finance",
        detail: "Latest run success",
        tone: "healthy",
        path: "/dags/publish_finance",
      },
    ],
  },
});

const assetEvents: FixtureResource = ({ rows }) => {
  const items = Array.from({ length: rows }, (_, index) => ({
    eventId: index + 1,
    assetId: 1,
    timestamp: new Date(Date.UTC(2026, 0, 15 - index, 5, 22)).toISOString(),
    sourceDagId: "daily_revenue",
    sourceTaskId: "dbt_run_marts",
    sourceRunId: `scheduled__${index}`,
    sourceMapIndex: null,
    triggeredRuns: 1,
  }));
  return { items, total: items.length };
};

const hour = (index: number) =>
  new Date(Date.UTC(2026, 0, 14, 11 + index)).toISOString();

const homeFixtures = {
  "home-health": () => [
    {
      facts: [
        "Scheduler",
        "Triggerer",
        "DAG processor",
        "Metadata database",
      ].map((label) => ({ kind: "health", label, tone: "healthy" })),
    },
  ],
  "home-failures": (({ rows, longText }) => {
    const items = [
      [
        "daily_revenue",
        "dbt_test",
        "ERROR FAIL 37 unique_fct_revenue_order_id",
        3,
      ],
      [
        "partner_sync",
        "fetch_files",
        "ConnectionError: files.partner.example timed out",
        1,
      ],
      ["score_usage", "score", "KeyError: 'amount'", 2],
    ]
      .slice(0, rows)
      .map(([id, task, cause, streak]) => ({
        id: String(id),
        title: `${id}${longText ? LONG : ""}`,
        streak: Number(streak),
        cause: `${cause}${longText ? LONG : ""}`,
        detail: `task ${task} · PythonOperator · try 3 of 3`,
        at: "2026-01-15T05:09:00Z",
        path: `/dags/${id}`,
        log: ["INFO Starting the task", String(cause), "INFO Task exited"],
        history: Array.from({ length: 14 }, (_, at) => ({
          label: at > 11 ? "Failed" : "Success",
          tone: at > 11 ? "unavailable" : "healthy",
          startedAt: hour(at),
          durationMs: 90_000,
        })),
        record: { dagId: String(id), dagRunId: "scheduled__51" },
      }));
    return {
      title: "Failing now",
      total: rows > 25 ? 9 : items.length,
      items,
      all: { label: "Show all 9 failing DAGs", path: "/dags?latest=failed" },
      calm: {
        title: "No DAG is failing",
        text: "No active DAG's latest run failed.",
        action: { label: "See past runs", path: "/runs" },
      },
    };
  }) as FixtureResource,
  "home-hours": (({ rows }) => ({
    hours: Array.from({ length: 24 }, (_, index) => ({
      at: hour(index),
      succeeded: rows ? 5 + ((index * 7) % 6) : 0,
      failed: rows && (index === 11 || index > 20) ? 2 : 0,
    })),
  })) as FixtureResource,
  "home-pools": (({ rows, longText }) => ({
    empty: "No pools.",
    items: POOLS.slice(0, rows).map(([name, , slots, running, waiting]) => ({
      key: name,
      title: `${name}${longText ? LONG : ""}`,
      detail: `${running} of ${slots}${waiting ? ` · ${waiting} waiting` : ""}`,
      meter: { value: running, max: slots },
    })),
  })) as FixtureResource,
  "home-running": (({ rows, longText }) => ({
    count: Math.min(rows, 3),
    empty: "Nothing is running.",
    items: ["events_rollup", "ingest_tickets", "export_events"]
      .slice(0, rows)
      .map((id, index) => ({
        key: id,
        title: `${id}${longText ? LONG : ""}`,
        pill: { label: "Running", tone: "info" },
        atLabel: "since",
        at: hour(index),
        detail: "usually 7 min",
        path: `/dags/${id}`,
      })),
  })) as FixtureResource,
  "home-changes": (({ rows, longText }) => ({
    empty: "No person's change among the latest 100 events.",
    items: EVENTS.filter(([owner]) => owner !== "airflow")
      .slice(0, rows)
      .map(([owner, event, dagId], index) => ({
        key: String(index),
        title: event,
        mono: true,
        initials: owner,
        detail: `${dagId}${longText ? LONG : ""}`,
        endAt: hour(index),
        path: `/dags/${dagId}`,
      })),
  })) as FixtureResource,
};

export const configureFixtures = {
  ...homeFixtures,
  "asset-list": assetList,
  "asset-header": assetHeader,
  "asset-lineage": assetLineage,
  "asset-event-list": assetEvents,
  "connection-list": connections,
  "variable-list": variables,
  "variable-value": () => ({
    value: '{"channels":["#data-alerts"],"on_call":true}',
  }),
  "pool-cards": pools,
  activity,
};
