/* An invented conversation about a failed run. */
import mark from "../../../../site/public/assets/dsui-agent-icon.webp";
import airflow from "../../../../site/public/assets/logos/airflow.svg";
import postgresql from "../../../../site/public/assets/logos/postgresql.svg";

export type Scene = "approval" | "answer" | "failed" | "empty" | "nomodel";
export type Permission = "ask" | "destructive" | "full";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const scenes: Scene[] = ["answer", "failed", "empty", "nomodel"];
export const scene: Scene =
  scenes.find((item) => item === stored("dsui-prototype-assistant")) ??
  "approval";

export const logos = { airflow, postgresql };
export const assistantMark = mark;

export const permissions: {
  value: Permission;
  label: string;
  description: string;
}[] = [
  {
    value: "ask",
    label: "Ask before changes",
    description: "Reads run freely. Every change waits for you.",
  },
  {
    value: "destructive",
    label: "Ask before deleting",
    description: "Only changes that cannot be undone wait for you.",
  },
  {
    value: "full",
    label: "Full access",
    description: "Everything your account may do runs without asking.",
  },
];

export interface Step {
  id: string;
  service: keyof typeof logos;
  title: string;
  result: string;
  detail: string;
}

export const steps: Step[] = [
  {
    id: "run",
    service: "airflow",
    title: "Read the failed run of nightly_orders",
    result: "load_orders failed",
    detail:
      'psycopg.errors.UniqueViolation: duplicate key value violates unique constraint "orders_pkey"\nDETAIL: Key (order_id)=(48213) already exists.',
  },
  {
    id: "table",
    service: "postgresql",
    title: "Queried staging.orders",
    result: "1 duplicated order",
    detail:
      "SELECT order_id, count(*) FROM staging.orders GROUP BY 1 HAVING count(*) > 1;\n\norder_id | count\n   48213 |     2",
  },
];

export const action = {
  name: "Delete rows",
  service: "postgresql" as const,
  serviceName: "Orders database",
  destructive: true,
  params: [
    ["Table", "staging.orders"],
    ["Rows", "1 duplicate of order_id 48213"],
  ],
  sql: "DELETE FROM staging.orders\nWHERE ctid IN (\n  SELECT ctid FROM staging.orders\n  WHERE order_id = 48213\n  ORDER BY loaded_at DESC\n  LIMIT 1\n);",
};

export const rerun =
  "airflow tasks clear nightly_orders --task-regex load_orders";
