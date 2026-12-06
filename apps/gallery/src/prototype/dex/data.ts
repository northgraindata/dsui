/* Invented projects, shaped like what `dex maintain` and `dex explore` print. */
import { ago } from "../shared/time";

export type Status = "valid" | "issues" | "incomplete" | "partial" | "running";
export type Axis = "schema" | "volume" | "grain" | "semantic";

export interface Run {
  id: string;
  at: Date;
  trigger: "manual" | "scheduled";
  status: Status;
  seconds: number;
  problems: number;
  commands: string;
}

export interface Finding {
  severity: "high" | "medium" | "low";
  source: "verify" | "drift";
  axis: string;
  identifier: string;
  column?: string;
  code: string;
  detail: string;
}

export interface Incident {
  id: string;
  title: string;
  openedAt: Date;
  closedAt?: Date;
  /** Dex closes an incident after two passes in a row. */
  passes: number;
  verdict: "cause" | "several" | "no_cause";
  summary: string;
  /** The incident in the Incidents plugin that follows this one. */
  ours?: string;
  /** What Dex looked at, with the finding each part answers. */
  evidence: string[];
}

export interface Project {
  id: string;
  name: string;
  connector: string;
  path: string;
  status: Status;
  runs: Run[];
  nextRunAt: Date | null;
  models: number;
  tested: number;
  drift: Record<Axis, number>;
  findings: Finding[];
  incidents: Incident[];
  untested: { model: string; rows: string; columns: number }[];
  tables: { object: string; type: string; rows: string; columns: number }[];
  metrics: {
    metric: string;
    type: string;
    label: string;
    dimensions: string;
  }[];
  plans: {
    id: string;
    intent: string;
    files: number;
    at: Date;
    state: string;
  }[];
  spend: { command: string; runs: number; amount: string }[];
}

export const verdictNames = {
  cause: "Cause found",
  several: "Several possible causes",
  no_cause: "No cause found",
};

export const statusNames: Record<Status, string> = {
  valid: "Valid",
  issues: "Issues",
  incomplete: "Incomplete",
  partial: "Partial check",
  running: "Running",
};

/* The names the shared styles color by. */
export const tones: Record<Status, string> = {
  valid: "success",
  issues: "failed",
  incomplete: "up_for_retry",
  partial: "none",
  running: "running",
};

const history = (pattern: Status[], every: number, offset = 0): Run[] =>
  pattern.map((status, index) => ({
    id: `r${offset + index}`,
    at: ago(offset * 60 + every * index + 20),
    trigger: index % 5 === 0 ? "manual" : "scheduled",
    status,
    seconds: 38 + ((index * 17) % 70),
    problems: status === "issues" ? 2 + (index % 3) : 0,
    commands: "verify, check, reconcile",
  }));

export const projects: Project[] = [
  {
    id: "analytics",
    name: "Analytics",
    connector: "Snowflake",
    path: "~/work/analytics",
    status: "issues",
    runs: history(
      [
        "issues",
        "issues",
        "valid",
        "valid",
        "valid",
        "valid",
        "incomplete",
        "valid",
        "valid",
        "valid",
        "valid",
        "valid",
      ],
      240,
    ),
    nextRunAt: ago(-95),
    models: 84,
    tested: 61,
    drift: { schema: 1, volume: 1, grain: 0, semantic: 0 },
    findings: [
      {
        severity: "high",
        source: "drift",
        axis: "volume",
        identifier: "fct_orders",
        code: "volume_drop",
        detail: "Row count fell 95% since the last snapshot (1.8M to 91k).",
      },
      {
        severity: "high",
        source: "drift",
        axis: "schema",
        identifier: "dim_customers",
        column: "region",
        code: "column_missing",
        detail: "The column was in the snapshot and is no longer in the table.",
      },
      {
        severity: "medium",
        source: "verify",
        axis: "declaration",
        identifier: "fct_payments",
        column: "payment_id",
        code: "grain_broken",
        detail: "Declared unique, but 412 values appear twice.",
      },
      {
        severity: "low",
        source: "verify",
        axis: "docs",
        identifier: "stg_events",
        code: "description_missing",
        detail: "The model has no description.",
      },
    ],
    incidents: [
      {
        id: "i3",
        title: "fct_orders lost most of its rows",
        openedAt: ago(215),
        passes: 0,
        verdict: "cause",
        summary:
          "stg_orders filters on a status that the source stopped sending after the 11 November deploy.",
        ours: "INC-41",
        evidence: [
          "fct_orders row count fell from 1.8M to 91k between two snapshots.",
          "stg_orders has filter status = 'complete'; the source now sends 'completed'.",
          "No other upstream model changed in that window.",
        ],
      },
      {
        id: "i2",
        title: "dim_customers dropped region",
        openedAt: ago(215),
        passes: 0,
        verdict: "several",
        summary: "Two upstream changes could explain it. Dex lists both.",
        ours: "INC-41",
        evidence: [
          "dim_customers.region is missing from the table.",
          "stg_customers renamed region to geo_region on 11 November.",
          "A second candidate: the seed file for regions was removed.",
        ],
      },
      {
        id: "i1",
        title: "fct_payments grain check failed",
        openedAt: ago(60 * 52),
        closedAt: ago(60 * 40),
        passes: 2,
        verdict: "cause",
        summary: "A retry job inserted duplicates. Fixed by the dedupe step.",
        evidence: [
          "412 payment_id values appeared twice on 3 November.",
          "A retried load inserted the same batch again.",
        ],
      },
    ],
    untested: [
      { model: "fct_refunds", rows: "212k", columns: 14 },
      { model: "dim_products", rows: "9k", columns: 22 },
      { model: "stg_sessions", rows: "48M", columns: 11 },
      { model: "int_cohorts", rows: "1.2M", columns: 9 },
    ],
    tables: [
      { object: "fct_orders", type: "table", rows: "91k", columns: 18 },
      { object: "fct_payments", type: "table", rows: "2.4M", columns: 12 },
      { object: "dim_customers", type: "table", rows: "310k", columns: 16 },
      { object: "stg_events", type: "view", rows: "48M", columns: 9 },
    ],
    metrics: [
      {
        metric: "revenue",
        type: "simple",
        label: "Revenue",
        dimensions: "order_date, region, channel",
      },
      {
        metric: "active_customers",
        type: "simple",
        label: "Active customers",
        dimensions: "order_date, region",
      },
      {
        metric: "revenue_per_customer",
        type: "ratio",
        label: "Revenue per customer",
        dimensions: "order_date",
      },
    ],
    plans: [
      {
        id: "p-218",
        intent: "Restore the order status filter",
        files: 2,
        at: ago(180),
        state: "Pending",
      },
      {
        id: "p-204",
        intent: "Add unique test to fct_payments",
        files: 1,
        at: ago(60 * 30),
        state: "Applied",
      },
    ],
    spend: [
      { command: "maintain check", runs: 12, amount: "41 warehouse-seconds" },
      { command: "maintain verify", runs: 12, amount: "9 warehouse-seconds" },
      { command: "explore profile", runs: 2, amount: "112 warehouse-seconds" },
    ],
  },
  {
    id: "billing",
    name: "Billing",
    connector: "DuckDB",
    path: "~/work/billing",
    status: "valid",
    runs: history(
      Array.from({ length: 12 }, () => "valid" as Status),
      360,
    ),
    nextRunAt: ago(-200),
    models: 23,
    tested: 23,
    drift: { schema: 0, volume: 0, grain: 0, semantic: 0 },
    findings: [],
    incidents: [],
    untested: [],
    tables: [
      { object: "invoices", type: "table", rows: "48k", columns: 15 },
      { object: "subscriptions", type: "table", rows: "6k", columns: 11 },
    ],
    metrics: [
      {
        metric: "mrr",
        type: "simple",
        label: "Monthly recurring revenue",
        dimensions: "month, plan",
      },
    ],
    plans: [],
    spend: [{ command: "maintain check", runs: 12, amount: "Free (DuckDB)" }],
  },
  {
    id: "marketing",
    name: "Marketing",
    connector: "BigQuery",
    path: "~/work/marketing",
    status: "running",
    runs: [
      {
        id: "m0",
        at: ago(2),
        trigger: "manual",
        status: "running",
        seconds: 0,
        problems: 0,
        commands: "verify, check",
      },
      ...history(["valid", "partial", "valid", "valid"], 480, 1),
    ],
    nextRunAt: null,
    models: 41,
    tested: 29,
    drift: { schema: 0, volume: 0, grain: 0, semantic: 0 },
    findings: [],
    incidents: [],
    untested: [{ model: "ads_spend_daily", rows: "3.1M", columns: 17 }],
    tables: [
      { object: "ads_spend_daily", type: "table", rows: "3.1M", columns: 17 },
    ],
    metrics: [],
    plans: [],
    spend: [{ command: "maintain check", runs: 5, amount: "3.2 GB billed" }],
  },
];

export const projectById = new Map(projects.map((item) => [item.id, item]));

export const BASE = "/plugins/dex";
export const LIST = `${BASE}/dex`;
export const projectPath = (id: string) => `${BASE}/projects/${id}`;

export const coverage = (project: Project) =>
  project.models ? Math.round((project.tested / project.models) * 100) : 0;
export const openIncidents = (project: Project) =>
  project.incidents.filter((incident) => !incident.closedAt);

/** The AI chat plugin: on with Dex skills off, off entirely, or ready. */
export type Chat = "available" | "enabled" | "missing";
export function chatState(): Chat {
  const asked = new URLSearchParams(location.search).get("chat");
  let stored: string | null = null;
  try {
    stored = sessionStorage.getItem("dsui-prototype-dex-chat");
  } catch {
    // Without storage the prototype shows its default.
  }
  const value = asked ?? stored;
  return value === "enabled" || value === "missing" ? value : "available";
}
export const SKILLS_DOCS = "https://docs.exmergo.com/dex/installation";

/** Whether our Incidents plugin is on, so a Dex incident can follow into it. */
export function incidentsPlugin(): boolean {
  return new URLSearchParams(location.search).get("incidents") !== "off";
}

export const tablePath = (project: string, name: string) =>
  `${projectPath(project)}/tables/${name}`;
export const metricPath = (project: string, name: string) =>
  `${projectPath(project)}/metrics/${name}`;
export const planPath = (project: string, id: string) =>
  `${projectPath(project)}/plans/${id}`;
export const incidentPath = (project: string, id: string) =>
  `${projectPath(project)}/incidents/${id}`;
export const runPath = (project: string, id: string) =>
  `${projectPath(project)}/runs/${id}`;
export const tabPath = (project: string, tab: string) =>
  `${projectPath(project)}?tab=${tab}`;
