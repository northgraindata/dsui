/*
 * What `dbt docs generate` describes beyond the graph: the project's overview
 * page, doc blocks, meta, groups, macros, metrics and semantic models from
 * manifest.json, and column types and table statistics from catalog.json.
 */
import { hash } from "../dagster/scenario";
import { ago } from "../shared/time";
import { type Resource, resources } from "./project";

export const projectName = "acme_analytics";
/** manifest.json's `metadata.adapter_type`. */
export const adapterType = "snowflake";
export const generatedAt = ago(528);

export const overview = `# Acme analytics

The warehouse models behind finance, product and growth reporting.

## Where to start

- **Finance:** \`fct_invoices\`, \`fct_revenue_daily\` and the \`revenue\` metric
- **Product:** \`fct_product_events\` and \`fct_daily_active_users\`
- **Growth:** \`fct_attribution\` and \`rpt_campaign_roi\`

## Layers

- **staging** renames and types one source table each. Nothing is joined here.
- **intermediate** holds joins that several marts share.
- **marts** are what people query, one folder for each team.

Ask in **#data-platform** before building on an intermediate model: it can change without notice.`;

/** Longer descriptions, as doc blocks hold them. */
const blocks: Record<string, string> = {
  fct_invoices: `One row per invoice, with its lines and discounts.

## Grain

One row for each \`invoice_id\`. Voided invoices stay, with \`status = 'void'\`.

## Use it for

- invoiced revenue by customer, plan or country
- month-end close

## Do not use it for

- **recognized** revenue: use \`rpt_revenue_recognition\`
- cash received: use \`fct_charges\``,
  dim_customers: `One row per paying or trial customer.

Identifiers come from Stripe, the application database and Salesforce. When they disagree, **Stripe wins** for billing fields.`,
};

export const docOf = (item: Resource) => blocks[item.name] ?? item.description;

/** catalog.json's table statistics. Views have none. */
export function statsOf(item: Resource) {
  if (
    !["source", "seed", "model", "snapshot"].includes(item.type) ||
    item.materialized === "view" ||
    item.materialized === "ephemeral"
  )
    return undefined;
  const rows = 40 + (hash(item.name) % 4_000_000);
  return {
    rows,
    bytes: rows * (60 + (hash(`${item.name}w`) % 180)),
    modified: ago(55 + (hash(`${item.name}m`) % 900)),
    owner: "TRANSFORMER",
  };
}

export function metaOf(item: Resource): [string, string][] {
  if (item.type !== "model" || !item.group.startsWith("marts")) return [];
  return [
    ["contains_pii", item.name.startsWith("dim_") ? "true" : "false"],
    ["freshness_sla", item.tags.includes("hourly") ? "2 hours" : "26 hours"],
  ];
}

/** Access, contract and constraints, which dbt keeps for models. */
export function governanceOf(item: Resource) {
  if (item.type !== "model") return undefined;
  const marts = item.group.startsWith("marts");
  const contract = ["fct_invoices", "dim_customers"].includes(item.name);
  return {
    access: marts ? (contract ? "public" : "protected") : "private",
    contract,
    constraints: contract
      ? [`primary_key (${item.columns[0]?.name})`, "not_null (account_id)"]
      : [],
  };
}

export interface Group {
  name: string;
  owner: string;
  email: string;
}

export const groups: Group[] = [
  {
    name: "finance-data",
    owner: "Finance data",
    email: "finance-data@example.com",
  },
  { name: "growth", owner: "Growth", email: "growth@example.com" },
  {
    name: "analytics",
    owner: "Analytics engineering",
    email: "analytics@example.com",
  },
];

export const exposureDetails: Record<
  string,
  {
    type: string;
    maturity: string;
    url: string;
    owner: { name: string; email: string };
  }
> = {
  board_revenue_dashboard: {
    type: "dashboard",
    maturity: "high",
    url: "https://tableau.example.com/views/board-revenue",
    owner: { name: "Finance data", email: "finance-data@example.com" },
  },
  finance_month_close: {
    type: "analysis",
    maturity: "high",
    url: "https://docs.example.com/finance/month-close",
    owner: { name: "Finance data", email: "finance-data@example.com" },
  },
  product_health_dashboard: {
    type: "dashboard",
    maturity: "medium",
    url: "https://looker.example.com/dashboards/42",
    owner: { name: "Analytics engineering", email: "analytics@example.com" },
  },
  growth_weekly_review: {
    type: "notebook",
    maturity: "low",
    url: "https://hex.example.com/app/growth-weekly",
    owner: { name: "Growth", email: "growth@example.com" },
  },
};

export const metrics: Record<
  string,
  { label: string; type: string; definition: [string, string][] }
> = {
  revenue: {
    label: "Revenue",
    type: "simple",
    definition: [
      ["measure", "invoice_amount"],
      ["filter", "status = 'paid'"],
    ],
  },
  mrr: {
    label: "MRR",
    type: "simple",
    definition: [["measure", "mrr_amount"]],
  },
  arr: {
    label: "ARR",
    type: "derived",
    definition: [
      ["expr", "mrr * 12"],
      ["metrics", "mrr"],
    ],
  },
  average_invoice_value: {
    label: "Average invoice value",
    type: "ratio",
    definition: [
      ["numerator", "invoice_amount"],
      ["denominator", "invoice_count"],
    ],
  },
  active_users: {
    label: "Active users",
    type: "simple",
    definition: [["measure", "distinct_users"]],
  },
};

export const semantics: Record<
  string,
  Record<"entities" | "dimensions" | "measures", [string, string][]>
> = {
  sem_invoices: {
    entities: [
      ["invoice", "primary"],
      ["account", "foreign"],
    ],
    dimensions: [
      ["created_at", "time, by day"],
      ["status", "categorical"],
      ["currency", "categorical"],
    ],
    measures: [
      ["invoice_amount", "sum of amount"],
      ["invoice_count", "count of invoice_id"],
    ],
  },
  sem_subscriptions: {
    entities: [
      ["subscription", "primary"],
      ["account", "foreign"],
    ],
    dimensions: [
      ["created_at", "time, by month"],
      ["status", "categorical"],
    ],
    measures: [["mrr_amount", "sum of amount"]],
  },
  sem_activity: {
    entities: [["account", "foreign"]],
    dimensions: [["created_at", "time, by day"]],
    measures: [["distinct_users", "count distinct of user_id"]],
  },
};

export interface Macro {
  name: string;
  path: string;
  description: string;
  arguments: [name: string, type: string, description: string][];
  sql: string;
}

export const macros: Macro[] = [
  {
    name: "cents_to_units",
    path: "macros/money/cents_to_units.sql",
    description: "Turns an amount in cents into currency units.",
    arguments: [
      ["column_name", "string", "The amount, in cents."],
      ["decimals", "integer", "Places to keep. Defaults to 2."],
    ],
    sql: "{% macro cents_to_units(column_name, decimals=2) %}\n    round({{ column_name }} / 100, {{ decimals }})\n{% endmacro %}\n",
  },
  {
    name: "convert_currency",
    path: "macros/money/convert_currency.sql",
    description:
      "Converts an amount to euros with the day's rate from `currency_rates`.",
    arguments: [
      ["amount", "string", "The amount column."],
      ["currency", "string", "The currency column."],
      ["day", "string", "The day to take the rate from."],
    ],
    sql: "{% macro convert_currency(amount, currency, day) %}\n    {{ amount }} * (\n        select rate from {{ ref('currency_rates') }}\n        where code = {{ currency }} and valid_on = {{ day }}\n    )\n{% endmacro %}\n",
  },
  {
    name: "generate_schema_name",
    path: "macros/generate_schema_name.sql",
    description:
      "Uses the custom schema alone in production, and prefixes it elsewhere.",
    arguments: [
      ["custom_schema_name", "string", "The schema set on the node."],
      ["node", "dict", "The node being built."],
    ],
    sql: "{% macro generate_schema_name(custom_schema_name, node) %}\n    {% if target.name == 'prod' and custom_schema_name %}\n        {{ custom_schema_name | trim }}\n    {% else %}\n        {{ target.schema }}_{{ custom_schema_name | trim }}\n    {% endif %}\n{% endmacro %}\n",
  },
];

/** How much of the project is described. */
export function coverage() {
  const described = resources.filter((item) =>
    ["model", "source", "seed", "snapshot"].includes(item.type),
  );
  const columns = described.flatMap((item) => item.columns);
  return {
    resources: [
      described.filter((item) => item.description).length,
      described.length,
    ] as const,
    columns: [
      columns.filter((column) => column.description).length,
      columns.length,
    ] as const,
    undocumented: described.filter((item) => !item.description),
  };
}

export const sizeOf = (bytes: number) =>
  bytes < 1e6
    ? `${(bytes / 1e3).toFixed(0)} KB`
    : bytes < 1e9
      ? `${(bytes / 1e6).toFixed(1)} MB`
      : `${(bytes / 1e9).toFixed(1)} GB`;
