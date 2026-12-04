/*
 * Invented compute pools, resource monitors, users and roles, shaped like
 * `SHOW COMPUTE POOLS`, `SHOW RESOURCE MONITORS`, `SHOW USERS`, `SHOW ROLES`
 * and `SHOW GRANTS`.
 */
import { ago } from "../shared/time";
import { broken } from "./access";

export interface Pool {
  name: string;
  state: "ACTIVE" | "SUSPENDED" | "RESIZING";
  family: string;
  nodes: [active: number, idle: number];
  limits: [min: number, max: number];
  autoSuspend: number;
}

export const pools: Pool[] = [
  {
    name: "ML_TRAINING_POOL",
    state: "ACTIVE",
    family: "GPU_NV_S",
    nodes: [2, 0],
    limits: [1, 4],
    autoSuspend: 3600,
  },
  {
    name: "SERVICES_POOL",
    state: "ACTIVE",
    family: "CPU_X64_S",
    nodes: [1, 1],
    limits: [2, 3],
    autoSuspend: 0,
  },
  {
    name: "NOTEBOOK_POOL",
    state: "SUSPENDED",
    family: "CPU_X64_XS",
    nodes: [0, 0],
    limits: [1, 2],
    autoSuspend: 600,
  },
];

export interface Monitor {
  name: string;
  quota: number;
  used: number;
  frequency: "Daily" | "Weekly" | "Monthly";
  /** What happens at a share of the quota, in percent. */
  triggers: [action: "NOTIFY" | "SUSPEND" | "SUSPEND_IMMEDIATE", at: number][];
  warehouses: string[];
}

export const monitors: Monitor[] = [
  {
    name: "TRANSFORM_MONTHLY",
    quota: 3_000,
    used: broken ? 2_841 : 1_620,
    frequency: "Monthly",
    triggers: [
      ["NOTIFY", 75],
      ["SUSPEND", 100],
    ],
    warehouses: ["TRANSFORM_WH"],
  },
  {
    name: "BI_MONTHLY",
    quota: 2_500,
    used: 1_924,
    frequency: "Monthly",
    triggers: [
      ["NOTIFY", 80],
      ["SUSPEND_IMMEDIATE", 110],
    ],
    warehouses: ["BI_WH", "REPORTING_WH"],
  },
  {
    name: "DEV_WEEKLY",
    quota: 50,
    used: 12,
    frequency: "Weekly",
    triggers: [["SUSPEND", 100]],
    warehouses: ["DEV_WH"],
  },
];

/** A monitor that is close to suspending its warehouses. */
export const closeToSuspending = monitors.filter(
  (item) =>
    item.used / item.quota > 0.9 &&
    item.triggers.some(([action]) => action !== "NOTIFY"),
);

export interface User {
  name: string;
  role: string;
  mfa: boolean;
  lastLogin?: Date;
  disabled: boolean;
  kind: "Person" | "Service";
}

const user = (
  name: string,
  role: string,
  kind: User["kind"],
  mfa: boolean,
  minutes?: number,
  disabled = false,
): User => ({
  name,
  role,
  kind,
  mfa,
  disabled,
  lastLogin: minutes === undefined ? undefined : ago(minutes),
});

export const users: User[] = [
  user("ANNA.K", "ANALYST", "Person", true, 12),
  user("MAREK.W", "DATA_SCIENTIST", "Person", true, 4),
  user("PIOTR.N", "SYSADMIN", "Person", true, 1_430),
  user("OLA.Z", "ANALYST", "Person", false, 61_000),
  user("FORMER.CONTRACTOR", "ANALYST", "Person", false, 190_000, true),
  user("DBT_PROD", "TRANSFORMER", "Service", false, 3),
  user("FIVETRAN", "LOADER", "Service", false, 8),
  user("METABASE", "REPORTER", "Service", false, 1),
  user("LOOKER", "REPORTER", "Service", false, 35),
  user("DSUI", "DSUI_MONITOR", "Service", false, 1),
  user("NEW.STARTER", "PUBLIC", "Person", false),
];

export const roles: { name: string; comment: string; grants: string[] }[] = [
  {
    name: "SYSADMIN",
    comment: "Creates warehouses and databases",
    grants: ["CREATE DATABASE ON ACCOUNT", "CREATE WAREHOUSE ON ACCOUNT"],
  },
  {
    name: "TRANSFORMER",
    comment: "dbt and tasks",
    grants: [
      "USAGE ON WAREHOUSE TRANSFORM_WH",
      "OWNERSHIP ON DATABASE ANALYTICS",
      "SELECT ON ALL TABLES IN DATABASE RAW",
    ],
  },
  {
    name: "LOADER",
    comment: "Ingestion",
    grants: ["USAGE ON WAREHOUSE INGEST_WH", "OWNERSHIP ON DATABASE RAW"],
  },
  {
    name: "ANALYST",
    comment: "People who query",
    grants: [
      "USAGE ON WAREHOUSE BI_WH",
      "SELECT ON ALL TABLES IN DATABASE ANALYTICS",
    ],
  },
  {
    name: "DATA_SCIENTIST",
    comment: "",
    grants: [
      "USAGE ON WAREHOUSE DATA_SCIENCE_WH",
      "SELECT ON ALL TABLES IN DATABASE ANALYTICS",
      "SELECT ON ALL TABLES IN DATABASE RAW",
    ],
  },
  {
    name: "REPORTER",
    comment: "BI tools",
    grants: [
      "USAGE ON WAREHOUSE REPORTING_WH",
      "SELECT ON ALL TABLES IN SCHEMA ANALYTICS.MARTS",
    ],
  },
  {
    name: "DSUI_MONITOR",
    comment: "What DSUI signs in with",
    grants: [
      "MONITOR EXECUTION ON ACCOUNT",
      "IMPORTED PRIVILEGES ON DATABASE SNOWFLAKE",
    ],
  },
];
