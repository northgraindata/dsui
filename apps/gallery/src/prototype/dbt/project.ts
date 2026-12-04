/* The project, as manifest.json and catalog.json describe it. */

import { hash } from "../dagster/scenario";
import { createSelector } from "../shared/graph/select";

export type ResourceType =
  | "source"
  | "seed"
  | "model"
  | "snapshot"
  | "exposure"
  | "semantic_model"
  | "metric";

export interface Column {
  name: string;
  type: string;
  description: string;
}

export interface Resource {
  /** dbt's unique_id. */
  key: string;
  name: string;
  type: ResourceType;
  /** The folder it lives in, which groups the graph. */
  group: string;
  materialized?: "view" | "table" | "incremental" | "ephemeral";
  database: string;
  schema: string;
  path: string;
  description: string;
  tags: string[];
  owner?: string;
  deps: string[];
  columns: Column[];
}

export interface DataTest {
  key: string;
  name: string;
  /** The generic test's name, or "singular" for a test that is its own SQL. */
  kind:
    | "unique"
    | "not_null"
    | "relationships"
    | "accepted_values"
    | "singular";
  resource: string;
  column?: string;
  severity: "error" | "warn";
  tags: string[];
  path: string;
}

export const resources: Resource[] = [];
const byName = new Map<string, Resource>();

const column = (name: string, type: string, description = ""): Column => ({
  name,
  type,
  description,
});

function columnsFor(name: string): Column[] {
  const entity = name
    .replace(/^(stg|int|dim|fct|rpt)_/, "")
    .split("__")
    .at(-1)
    ?.replace(/s$/, "") as string;
  return [
    column(
      `${entity}_id`,
      "VARCHAR",
      `The ${entity.replaceAll("_", " ")}'s id.`,
    ),
    column("account_id", "VARCHAR", "The account it belongs to."),
    column("status", "VARCHAR"),
    column(
      "amount",
      "NUMBER(18,2)",
      hash(name) % 2 ? "In the account's currency." : "",
    ),
    column("currency", "VARCHAR(3)"),
    column("created_at", "TIMESTAMP_NTZ", "When the record was created."),
    column("updated_at", "TIMESTAMP_NTZ"),
  ].slice(0, 4 + (hash(name) % 4));
}

function add(
  type: ResourceType,
  group: string,
  name: string,
  deps: string[],
  extra: Partial<Resource> = {},
) {
  const prefix = type === "source" ? "source.acme" : `${type}.acme`;
  const resource: Resource = {
    key: `${prefix}.${name}`,
    name,
    type,
    group,
    database: type === "source" ? "RAW" : "ANALYTICS",
    schema: group.replace("/", "_"),
    path:
      type === "semantic_model" || type === "metric"
        ? "models/semantic/_semantic.yml"
        : type === "source"
          ? `models/staging/${group.replace("sources/", "")}/_sources.yml`
          : type === "seed"
            ? `seeds/${name}.csv`
            : type === "snapshot"
              ? `snapshots/${name}.sql`
              : type === "exposure"
                ? "models/_exposures.yml"
                : `models/${group}/${name}.sql`,
    description: "",
    tags: [],
    columns: ["exposure", "semantic_model", "metric"].includes(type)
      ? []
      : columnsFor(name),
    deps: deps.map((dep) => {
      const found = byName.get(dep);
      if (!found) throw new Error(`Unknown ref ${dep} in ${name}`);
      return found.key;
    }),
    ...extra,
  };
  resources.push(resource);
  byName.set(name, resource);
}

const sourceTables: Record<string, string> = {
  stripe:
    "charges refunds invoices invoice_lines customers subscriptions payouts prices products",
  shopify: "orders order_lines products customers inventory",
  app: "users organizations memberships projects sessions events",
  hubspot: "companies deals email_events ad_spend",
  segment: "page_views track_events identifies",
};

for (const [source, tables] of Object.entries(sourceTables))
  for (const table of tables.split(" "))
    add("source", `sources/${source}`, `${source}.${table}`, [], {
      schema: source,
      description: `The ${table.replaceAll("_", " ")} table as ${source} delivers it.`,
      tags: ["raw"],
    });

for (const seed of [
  "country_codes",
  "currency_rates",
  "plan_mapping",
  "internal_accounts",
])
  add("seed", "seeds", seed, [], {
    materialized: undefined,
    description: `Hand-kept ${seed.replaceAll("_", " ")}.`,
  });

for (const [source, tables] of Object.entries(sourceTables))
  for (const table of tables.split(" "))
    add(
      "model",
      `staging/${source}`,
      `stg_${source}__${table}`,
      [`${source}.${table}`],
      {
        materialized: "view",
        tags: [
          "staging",
          source === "stripe" || source === "app" ? "hourly" : "daily",
        ],
        description: `Renamed and typed ${table.replaceAll("_", " ")} from ${source}.`,
        owner: "analytics",
      },
    );

add("snapshot", "snapshots", "customers_snapshot", ["stg_stripe__customers"], {
  description: "How each customer changed over time.",
});
add(
  "snapshot",
  "snapshots",
  "subscriptions_snapshot",
  ["stg_stripe__subscriptions"],
  { description: "How each subscription changed over time." },
);

const models: [
  group: string,
  name: string,
  deps: string[],
  materialized: NonNullable<Resource["materialized"]>,
  description: string,
][] = [
  [
    "intermediate",
    "int_invoice_lines_priced",
    ["stg_stripe__invoice_lines", "stg_stripe__prices", "currency_rates"],
    "ephemeral",
    "Invoice lines in one currency.",
  ],
  [
    "intermediate",
    "int_charges_net",
    ["stg_stripe__charges", "stg_stripe__refunds"],
    "view",
    "Charges net of refunds.",
  ],
  [
    "intermediate",
    "int_orders_enriched",
    ["stg_shopify__orders", "stg_shopify__order_lines", "country_codes"],
    "view",
    "Orders with their lines and country.",
  ],
  [
    "intermediate",
    "int_user_sessions",
    ["stg_app__sessions", "stg_segment__identifies"],
    "incremental",
    "Sessions matched to users.",
  ],
  [
    "intermediate",
    "int_account_matching",
    ["stg_hubspot__companies", "stg_app__organizations", "internal_accounts"],
    "table",
    "Companies matched across sales and product.",
  ],
  [
    "intermediate",
    "int_marketing_touches",
    ["stg_hubspot__email_events", "stg_segment__page_views"],
    "incremental",
    "Every marketing contact.",
  ],
  [
    "marts/core",
    "dim_customers",
    ["customers_snapshot", "int_account_matching", "stg_app__users"],
    "table",
    "One row per customer.",
  ],
  [
    "marts/core",
    "dim_accounts",
    ["int_account_matching", "stg_app__memberships"],
    "table",
    "One row per account.",
  ],
  [
    "marts/core",
    "dim_products",
    ["stg_stripe__products", "stg_shopify__products", "plan_mapping"],
    "table",
    "Everything that can be sold.",
  ],
  [
    "marts/finance",
    "fct_invoices",
    ["int_invoice_lines_priced", "stg_stripe__invoices", "dim_customers"],
    "incremental",
    "One row per invoice, with its lines and discounts.",
  ],
  [
    "marts/finance",
    "fct_charges",
    ["int_charges_net", "dim_customers"],
    "incremental",
    "One row per card charge.",
  ],
  [
    "marts/finance",
    "fct_subscriptions",
    ["subscriptions_snapshot", "dim_products"],
    "table",
    "Subscription state for each day.",
  ],
  [
    "marts/finance",
    "fct_mrr",
    ["fct_subscriptions", "dim_accounts"],
    "table",
    "Monthly recurring revenue.",
  ],
  [
    "marts/finance",
    "fct_revenue_daily",
    ["fct_invoices", "fct_charges"],
    "table",
    "Revenue by day.",
  ],
  [
    "marts/finance",
    "rpt_arr_bridge",
    ["fct_mrr", "dim_customers"],
    "table",
    "What moved annual recurring revenue.",
  ],
  [
    "marts/finance",
    "rpt_revenue_recognition",
    ["fct_invoices", "dim_products"],
    "table",
    "Revenue by the month it is earned.",
  ],
  [
    "marts/product",
    "fct_product_events",
    ["stg_app__events", "stg_segment__track_events", "int_user_sessions"],
    "incremental",
    "What users do in the product.",
  ],
  [
    "marts/product",
    "fct_daily_active_users",
    ["fct_product_events", "dim_accounts"],
    "incremental",
    "Active users by day.",
  ],
  [
    "marts/product",
    "rpt_activation_funnel",
    ["fct_product_events", "dim_customers"],
    "table",
    "How new users reach their first value.",
  ],
  [
    "marts/product",
    "rpt_retention_weekly",
    ["fct_daily_active_users"],
    "table",
    "Weekly retention by cohort.",
  ],
  [
    "marts/marketing",
    "fct_orders",
    ["int_orders_enriched", "dim_customers"],
    "incremental",
    "Shop orders.",
  ],
  [
    "marts/marketing",
    "fct_attribution",
    ["int_marketing_touches", "dim_accounts", "stg_hubspot__deals"],
    "table",
    "Which touches led to a deal.",
  ],
  [
    "marts/marketing",
    "rpt_campaign_roi",
    ["fct_attribution", "stg_hubspot__ad_spend", "fct_orders"],
    "table",
    "Return on each campaign.",
  ],
];
for (const [group, name, deps, materialized, description] of models)
  add("model", group, name, deps, {
    materialized,
    description,
    owner: group.endsWith("finance")
      ? "finance-data"
      : group.endsWith("marketing")
        ? "growth"
        : "analytics",
    tags: group.startsWith("marts/finance")
      ? ["finance", "hourly"]
      : group === "intermediate"
        ? ["hourly"]
        : ["daily"],
  });

for (const [name, deps, description] of [
  [
    "board_revenue_dashboard",
    ["fct_revenue_daily", "rpt_arr_bridge"],
    "The board's revenue dashboard in Tableau.",
  ],
  [
    "finance_month_close",
    ["rpt_revenue_recognition", "fct_invoices"],
    "The month-end close workbook.",
  ],
  [
    "product_health_dashboard",
    ["rpt_retention_weekly", "rpt_activation_funnel"],
    "Product health in Looker.",
  ],
  [
    "growth_weekly_review",
    ["rpt_campaign_roi"],
    "The growth team's weekly review.",
  ],
] as const)
  add("exposure", "exposures", name, [...deps], {
    description,
    database: "",
    schema: "",
  });

for (const [name, model] of [
  ["sem_invoices", "fct_invoices"],
  ["sem_subscriptions", "fct_mrr"],
  ["sem_activity", "fct_daily_active_users"],
] as const)
  add("semantic_model", "semantic", name, [model], {
    description: `What can be measured on ${model}.`,
    owner: "analytics",
    database: "",
    schema: "",
  });

for (const [name, model, description] of [
  ["revenue", "sem_invoices", "Invoiced revenue, net of discounts."],
  ["mrr", "sem_subscriptions", "Monthly recurring revenue."],
  ["arr", "sem_subscriptions", "Annual recurring revenue, twelve times MRR."],
  ["average_invoice_value", "sem_invoices", "Revenue divided by invoices."],
  ["active_users", "sem_activity", "Users who did something in the period."],
] as const)
  add("metric", "semantic", name, [model], {
    description,
    owner: "analytics",
    database: "",
    schema: "",
  });

// A real project has gaps in its documentation.
for (const name of [
  "stg_segment__identifies",
  "stg_shopify__inventory",
  "stg_app__sessions",
  "int_user_sessions",
  "rpt_campaign_roi",
])
  (byName.get(name) as Resource).description = "";

export const resourceByKey = new Map(resources.map((item) => [item.key, item]));
export const named = (name: string) => byName.get(name) as Resource;

export const tests: DataTest[] = [];

function dataTest(
  resource: Resource,
  kind: DataTest["kind"],
  target: string | undefined,
  name: string,
  severity: DataTest["severity"] = "error",
) {
  tests.push({
    key: `test.acme.${name}`,
    name,
    kind,
    resource: resource.key,
    column: target,
    severity,
    tags: resource.tags,
    path:
      kind === "singular"
        ? `tests/${name}.sql`
        : `models/${resource.group}/_models.yml`,
  });
}

for (const resource of resources) {
  if (resource.type !== "model" && resource.type !== "snapshot") continue;
  if (resource.materialized === "ephemeral") continue;
  const id = resource.columns[0]?.name as string;
  dataTest(resource, "unique", id, `unique_${resource.name}_${id}`);
  dataTest(resource, "not_null", id, `not_null_${resource.name}_${id}`);
  if (resource.name.startsWith("fct_") || resource.name.startsWith("int_"))
    dataTest(
      resource,
      "relationships",
      "account_id",
      `relationships_${resource.name}_account_id`,
      "warn",
    );
  if (
    resource.columns.some((item) => item.name === "status") &&
    hash(resource.name) % 3 === 0
  )
    dataTest(
      resource,
      "accepted_values",
      "status",
      `accepted_values_${resource.name}_status`,
      "warn",
    );
}
dataTest(
  named("dim_customers"),
  "unique",
  "email",
  "unique_dim_customers_email",
  "warn",
);
dataTest(
  named("fct_revenue_daily"),
  "singular",
  undefined,
  "assert_revenue_matches_payouts",
);
dataTest(
  named("fct_mrr"),
  "singular",
  undefined,
  "assert_mrr_is_never_negative",
);

export const testByKey = new Map(tests.map((item) => [item.key, item]));
export const testsOf = (resource: string) =>
  tests.filter((item) => item.resource === resource);

/** The groups' order in lists, from sources to what people look at. */
export const folders = [...new Set(resources.map((item) => item.group))];

const selector = createSelector<Resource>(resources, {
  tag: (item, value) => item.tags.includes(value),
  source: (item, value) =>
    item.type === "source" &&
    (item.name === value || item.name.startsWith(`${value}.`)),
  resource_type: (item, value) => item.type === value,
  config: (item, value) => `materialized:${item.materialized}` === value,
  path: (item, value) => item.path.startsWith(value.replace(/\*$/, "")),
  exposure: (item, value) => item.type === "exposure" && item.name === value,
});
export const { select, reach, downstream } = selector;

/** The SQL as written, and as dbt compiles it. */
export function codeOf(
  resource: Resource,
): { raw: string; compiled: string } | undefined {
  if (resource.type !== "model" && resource.type !== "snapshot")
    return undefined;
  const refs = resource.deps.map((key) => resourceByKey.get(key) as Resource);
  const raw = (item: Resource) =>
    item.type === "source"
      ? `{{ source('${item.name.split(".")[0]}', '${item.name.split(".")[1]}') }}`
      : `{{ ref('${item.name}') }}`;
  const relation = (item: Resource) =>
    item.type === "source"
      ? `RAW.${item.name.toUpperCase()}`
      : `ANALYTICS.${item.schema.toUpperCase()}.${item.name.toUpperCase()}`;
  const body = (name: (item: Resource) => string) =>
    [
      "with",
      refs
        .map(
          (item) =>
            `    ${item.name.replace(".", "_")} as (\n        select * from ${name(item)}\n    )`,
        )
        .join(",\n\n"),
      "",
      "select",
      resource.columns.map((item) => `    ${item.name}`).join(",\n"),
      `from ${refs[0]?.name.replace(".", "_")}`,
      ...refs
        .slice(1)
        .map(
          (item) =>
            `left join ${item.name.replace(".", "_")} using (account_id)`,
        ),
    ].join("\n");
  const config = resource.materialized
    ? `{{ config(materialized='${resource.materialized}'${resource.materialized === "incremental" ? `, unique_key='${resource.columns[0]?.name}'` : ""}) }}\n\n`
    : "";
  return { raw: `${config}${body(raw)}\n`, compiled: `${body(relation)}\n` };
}
