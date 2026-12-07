/* What Dex would print for one table, metric or plan, invented to match. */
import type { Project } from "./data";

export interface Column {
  name: string;
  type: string;
  tests: string;
}

const testsFor = (tested: boolean, index: number) => {
  if (!tested) return "-";
  return index === 0 ? "unique, not null" : "not null";
};

const columnsFor = (name: string, tested: boolean): Column[] => {
  const key = name.replace(/^(fct|dim|stg|int)_/, "");
  const names: [string, string][] = name.startsWith("dim_")
    ? [
        [`${key.replace(/s$/, "")}_id`, "bigint"],
        ["name", "varchar"],
        ["region", "varchar"],
        ["created_at", "timestamp"],
      ]
    : [
        [`${key.replace(/s$/, "")}_id`, "bigint"],
        ["customer_id", "bigint"],
        ["amount", "numeric(12,2)"],
        ["status", "varchar"],
        ["created_at", "timestamp"],
      ];
  return names.map(([column, type], index) => ({
    name: column,
    type,
    tests: testsFor(tested, index),
  }));
};

export function tableOf(project: Project, name: string) {
  const table = project.tables.find((item) => item.object === name);
  const untested = project.untested.find((item) => item.model === name);
  const tested = !untested;
  return {
    object: name,
    type: table?.type ?? "table",
    rows: table?.rows ?? untested?.rows ?? "-",
    columns: columnsFor(name, tested),
    tested,
  };
}

const expressions: Record<string, string> = {
  revenue: "sum(fct_orders.amount)",
  active_customers: "count_distinct(fct_orders.customer_id)",
  revenue_per_customer: "revenue / active_customers",
  mrr: "sum(subscriptions.monthly_amount)",
};

export function metricOf(project: Project, name: string) {
  const metric = project.metrics.find((item) => item.metric === name);
  return metric
    ? {
        ...metric,
        expression: expressions[name] ?? `sum(${name})`,
        model: metric.type === "ratio" ? "Two metrics" : "fct_orders",
        description: `${metric.label}, as declared in the semantic layer.`,
        dimensionList: metric.dimensions.split(", "),
      }
    : undefined;
}

export const planDiff = (id: string) => ({
  files: [
    {
      path: "models/staging/stg_orders.sql",
      lines: [
        " select",
        "   order_id,",
        "   customer_id,",
        "-  amount",
        "+  amount,",
        "+  status",
        " from {{ source('shop', 'orders') }}",
        "-where status = 'complete'",
        "+where status = 'completed'",
      ],
    },
    {
      path: "models/staging/schema.yml",
      lines: [
        "   - name: stg_orders",
        "     columns:",
        "       - name: order_id",
        "         tests: [unique, not_null]",
        `+      # ${id}`,
        "+      - name: status",
        "+        tests: [not_null]",
      ],
    },
  ],
});
