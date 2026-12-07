/* Invented repositories, shaped like the plugin's connections. */
import airflow from "../../../../site/public/assets/logos/airflow.svg";
import clickhouse from "../../../../site/public/assets/logos/clickhouse.png";
import dbt from "../../../../site/public/assets/logos/dbt.png";
import postgresql from "../../../../site/public/assets/logos/postgresql.svg";
import snowflake from "../../../../site/public/assets/logos/snowflake.svg";
import github from "../shared/brands/github.svg";
import gitlab from "../shared/brands/gitlab.svg";
import { ago } from "../shared/time";

export type CodeState =
  | "mixed"
  | "healthy"
  | "first"
  | "failing"
  | "many"
  | "none";
export type Provider = "github" | "gitlab" | "local";
export type Status = "ready" | "syncing" | "failed";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const states: CodeState[] = ["healthy", "first", "failing", "many", "none"];
export const state: CodeState =
  states.find((item) => item === stored("dsui-prototype-code-state")) ??
  "mixed";

export const BASE = "/plugins/code-repository";
export const LIST = `${BASE}/overview`;
export const servicePath = (id: string) => `${BASE}/services/${id}`;
export const filesPath = (service: string, connection: string, file = "") =>
  `${BASE}/services/${service}/connections/${connection}/files/${file}`;

export const providerNames: Record<Provider, string> = {
  github: "GitHub",
  gitlab: "GitLab",
  local: "Local folder",
};
export const providerLogos: Partial<Record<Provider, string>> = {
  github,
  gitlab,
};

export interface Connection {
  id: string;
  name: string;
  provider: Provider;
  repository: string;
  branch: string;
  folder: string;
  instructions: string;
  status: Status;
  error?: string;
  version: string;
  fetchedAt: Date;
  files: number;
}

export interface Service {
  id: string;
  name: string;
  adapter: string;
  icon: string;
  connections: Connection[];
}

const connection = (
  id: string,
  name: string,
  provider: Provider,
  repository: string,
  more: Partial<Connection> = {},
): Connection => ({
  id,
  name,
  provider,
  repository,
  branch: provider === "local" ? "" : "main",
  folder: "",
  instructions: "",
  status: "ready",
  version: "3f9c2a1",
  fetchedAt: ago(11),
  files: 184,
  ...more,
});

const usual: Record<string, Connection[]> = {
  dbt: [
    connection("models", "dbt models", "github", "acme/analytics", {
      folder: "dbt",
      instructions:
        "Staging models are one per source table. Marts are what dashboards read.",
    }),
    connection("macros", "Shared macros", "gitlab", "data/dbt-macros", {
      status: "failed",
      error: "Authentication failed: the token has expired",
      fetchedAt: ago(60 * 31),
      files: 22,
    }),
  ],
  airflow: [
    connection("dags", "DAGs", "github", "acme/pipelines", {
      folder: "dags",
      status: "syncing",
      version: "a07b11e",
      files: 41,
    }),
  ],
  orders: [
    connection("migrations", "Migrations", "local", "/srv/code/orders-db", {
      version: "snapshot 12:40",
      files: 67,
    }),
  ],
};

const each = (change: (item: Connection) => Partial<Connection>) =>
  Object.fromEntries(
    Object.entries(usual).map(([id, list]) => [
      id,
      list.map((item) => ({ ...item, ...change(item) })),
    ]),
  );

const failures: Record<string, string> = {
  models: "Repository not found, or the token cannot read it",
  macros: "Authentication failed: the token has expired",
  dags: "Branch main does not exist",
  migrations: "Folder is outside the allowed local roots",
};

/* A company that connects everything, with names that do not fit. */
const crowd = Array.from({ length: 9 }, (_, index) =>
  connection(
    `extra-${index}`,
    `Reporting transformations for region ${index + 1}`,
    index % 2 ? "gitlab" : "github",
    `acme-data-platform/regional-reporting-transformations-${index + 1}`,
    {
      folder: "transformations/reporting/daily",
      branch: "release/2026-11-quarterly-close",
      files: 1200 + index * 87,
    },
  ),
);

const linked: Record<string, Connection[]> = {
  mixed: usual,
  healthy: each((item) => ({
    status: "ready" as const,
    error: undefined,
    fetchedAt: ago(item.files % 14),
  })),
  /* Just connected: nothing has arrived yet. */
  first: {
    dbt: [
      connection("models", "dbt models", "github", "acme/analytics", {
        status: "syncing",
        version: "-",
        files: 0,
      }),
    ],
  },
  failing: each((item) => ({
    status: "failed" as const,
    error: failures[item.id],
    fetchedAt: ago(60 * 26),
  })),
  many: { ...usual, events: crowd },
  none: {},
}[state] as Record<string, Connection[]>;

export const services: Service[] = [
  ["dbt", "Analytics dbt", "dbt", dbt],
  ["airflow", "Airflow", "Airflow", airflow],
  ["orders", "Orders database", "PostgreSQL", postgresql],
  ["events", "Events warehouse", "ClickHouse", clickhouse],
  ["warehouse", "Snowflake", "Snowflake", snowflake],
].map(([id, name, adapter, icon]) => ({
  id: id as string,
  name: name as string,
  adapter: adapter as string,
  icon: icon as string,
  connections: linked[id as string] ?? [],
}));

export const serviceById = new Map(services.map((item) => [item.id, item]));

export const repositories = [
  "acme/analytics",
  "acme/pipelines",
  "acme/app",
  "acme/infra",
];
export const branches = ["main", "develop", "release/2026-11"];
export const folders = ["", "dbt", "dags", "sql/migrations"];

export const files: Record<string, string> = {
  "dbt_project.yml":
    "name: analytics\nversion: 1.0.0\nprofile: warehouse\nmodel-paths: [models]\n",
  "models/marts/fct_orders.sql":
    "-- One row per order, with its revenue.\nSELECT\n  o.order_id,\n  o.customer_id,\n  SUM(i.amount) AS revenue,\n  o.created_at\nFROM {{ ref('stg_orders') }} AS o\nLEFT JOIN {{ ref('stg_order_items') }} AS i ON i.order_id = o.order_id\nGROUP BY o.order_id, o.customer_id, o.created_at\n",
  "models/marts/dim_customers.sql":
    "SELECT customer_id, email, created_at\nFROM {{ ref('stg_customers') }}\n",
  "models/staging/stg_orders.sql":
    "SELECT id AS order_id, customer_id, created_at\nFROM {{ source('app', 'orders') }}\n",
  "models/staging/stg_customers.sql":
    "SELECT id AS customer_id, email, created_at\nFROM {{ source('app', 'customers') }}\n",
  "macros/cents_to_dollars.sql":
    "{% macro cents_to_dollars(column) %}\n  ({{ column }} / 100.0)::numeric(16, 2)\n{% endmacro %}\n",
  "README.md": "# Analytics\n\nModels that feed the company dashboards.\n",
};
