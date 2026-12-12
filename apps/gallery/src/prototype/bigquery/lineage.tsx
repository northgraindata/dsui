/*
 * What writes into a table and what reads it, from the destination and
 * referenced tables of the project's jobs.
 */
import { Button } from "@northgraindata/dsui-ui";
import { useMemo } from "react";
import { Glyph, type GlyphName } from "../shared/glyphs";
import { Graph } from "../shared/graph/canvas";
import { createSelector } from "../shared/graph/select";
import { go, Panel } from "../shared/ui";
import { type Item, itemByKey, items } from "./catalog-data";
import { PROJECT } from "./data";
import { objectPath } from "./parts";

interface Node {
  key: string;
  name: string;
  group: string;
  deps: string[];
  by: string;
  icon: GlyphName;
}

const t = (name: string) => `${PROJECT}.${name}`;
const outside = (
  key: string,
  group: string,
  by: string,
  icon: GlyphName,
  deps: string[] = [],
): Node => ({ key, name: key, group, by, icon, deps });

const feeds: Record<string, [by: string, deps: string[]]> = {
  "acme-raw.shop.orders": ["Load job", ["gs://acme-landing/orders"]],
  "acme-raw.shop.customers": ["Load job", ["gs://acme-landing/customers"]],
  [t("staging.stg_orders")]: ["View", ["acme-raw.shop.orders"]],
  [t("marts.dim_customers")]: ["dbt", ["acme-raw.shop.customers"]],
  [t("marts.fct_orders")]: [
    "dbt",
    [t("staging.stg_orders"), t("marts.dim_customers")],
  ],
  [t("marts.daily_revenue")]: ["Scheduled query", [t("marts.fct_orders")]],
  [t("marts.revenue_by_day_mv")]: [
    "Materialized view",
    [t("marts.fct_orders")],
  ],
  [t("marts.customer_ltv")]: ["Scheduled query", [t("marts.fct_orders")]],
  [t("marketing.ads_stats")]: ["Data transfer", ["Google Ads"]],
  [t("analytics.events")]: ["Data transfer", ["Google Analytics 4"]],
  [t("analytics.sessions")]: ["View", [t("analytics.events")]],
};

const nodes: Node[] = [
  ...items.map((item) => ({
    key: item.key,
    name: item.name,
    group: item.dataset,
    by: feeds[item.key]?.[0] ?? "No writer seen",
    icon: (item.kind === "view" ? "view" : "table") as GlyphName,
    deps: feeds[item.key]?.[1] ?? [],
  })),
  outside("gs://acme-landing/orders", "Cloud Storage", "Files", "bucket"),
  outside("gs://acme-landing/customers", "Cloud Storage", "Files", "bucket"),
  outside("Google Ads", "Sources", "Source", "plug"),
  outside("Google Analytics 4", "Sources", "Source", "plug"),
  outside("Revenue dashboard", "Looker", "Reads it", "view", [
    t("marts.daily_revenue"),
  ]),
  outside("Orders explore", "Looker", "Reads it", "view", [
    t("marts.fct_orders"),
    t("marts.dim_customers"),
  ]),
  outside("Marketing spend", "Looker", "Reads it", "view", [
    t("marketing.ads_stats"),
  ]),
];

const { select, reach, byKey } = createSelector(nodes, {});

export function Lineage({ item }: { item: Item }) {
  const around = useMemo(() => {
    const keys = new Set([
      item.key,
      ...reach([item.key], "up", 1),
      ...reach([item.key], "down", 1),
    ]);
    return nodes.filter((node) => keys.has(node.key));
  }, [item.key]);
  if (around.length === 1)
    return <Panel>No job has written to or read from this table.</Panel>;
  const card = (key: string) => {
    const node = byKey.get(key) as Node;
    const broken = itemByKey.get(key)?.problem;
    return {
      tone: broken ? "failed" : key === item.key ? "running" : "none",
      label: broken?.label ?? node.by,
      content: (
        <>
          <strong>{node.name}</strong>
          <small>{broken?.label ?? node.by}</small>
        </>
      ),
    };
  };
  return (
    <Panel flush>
      <div className="bq-graph">
        <Graph
          stateKey={`bq:lineage:${item.key}`}
          nodes={around}
          noun="objects"
          openAll
          select={select}
          reach={reach}
          placeholder="Filter, such as +fct_orders or daily*"
          help="Nothing here matches."
          filters={[]}
          card={card}
          groupIcon={() => <Glyph name="layers" size={14} />}
          onOpen={(key) => itemByKey.has(key) && go(objectPath(key))}
          panel={(key) => (
            <div className="bq-node">
              <strong>{byKey.get(key)?.name}</strong>
              <small>{byKey.get(key)?.by}</small>
              {itemByKey.has(key) && key !== item.key ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="small"
                  onClick={() => go(objectPath(key))}
                >
                  Open table
                </Button>
              ) : null}
            </div>
          )}
        />
      </div>
    </Panel>
  );
}
