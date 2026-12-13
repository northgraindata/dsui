import type { z } from "@northgraindata/dsui-plugin-sdk";
import type { cardSchema } from "./schema";

type Wave = {
  count: number;
  base: number;
  amplitude: number;
  drift: number;
  seed: number;
};

/** Believable made-up values for a series. */
const days = ({ count, base, amplitude, drift, seed }: Wave) =>
  Array.from({ length: count }, (_, index) =>
    Math.round(
      base +
        drift * index +
        amplitude * Math.sin(index * 0.9 + seed) +
        amplitude * 0.4 * Math.cos(index * 2.1 + seed * 3),
    ),
  );

/** One card of each kind and layout, as a model would send them. */
export const exampleCards: Record<string, z.input<typeof cardSchema>> = {
  "chart-bars": {
    type: "chart",
    chart: "bars",
    topic: "revenue by country",
    title: "Revenue last week: $412,380, up 6.2%",
    subtitle: "Germany grew on the spring campaign that started Monday",
    source: "fct_revenue · Snowflake",
    unit: "money",
    labels: ["Germany", "Poland", "United Kingdom", "Everywhere else"],
    series: [
      { name: "Last week", values: [128_400, 96_210, 88_950, 98_820] },
      { name: "Week before", values: [112_530, 93_410, 92_850, 94_020] },
    ],
  },
  "chart-columns": {
    type: "chart",
    chart: "columns",
    topic: "orders per day",
    title: "Orders this week vs last week",
    subtitle: "Saturday is the only day below last week",
    source: "fct_orders · Snowflake",
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    series: [
      { name: "This week", values: [1840, 1920, 2010, 1985, 2240, 1420, 1380] },
      { name: "Last week", values: [1710, 1805, 1890, 1902, 2100, 1610, 1300] },
    ],
    highlight: 5,
  },
  "chart-line": {
    type: "chart",
    chart: "line",
    topic: "active customers",
    title: "Active customers, last 30 days",
    subtitle: "Up 9% since the pricing change on 1 Dec",
    source: "dim_customers · Snowflake",
    labels: Array.from({ length: 30 }, (_, index) => {
      const day = index + 15;
      return day > 30 ? `${day - 30} Dec` : `${day} Nov`;
    }),
    series: [
      {
        name: "Last 30 days",
        values: days({
          count: 30,
          base: 11_200,
          amplitude: 260,
          drift: 42,
          seed: 2,
        }),
      },
      {
        name: "30 days before",
        values: days({
          count: 30,
          base: 10_900,
          amplitude: 240,
          drift: 8,
          seed: 5,
        }),
      },
    ],
    highlight: 16,
  },
  "kpi-single": {
    type: "kpi",
    topic: "revenue",
    title: "Revenue last week",
    source: "fct_revenue · Snowflake",
    metrics: [
      {
        label: "Revenue",
        value: 412_380,
        previous: 388_240,
        compared: "the week before",
        unit: "money",
        trend: days({
          count: 12,
          base: 380_000,
          amplitude: 14_000,
          drift: 3_000,
          seed: 1,
        }),
        trendLabel: "last 12 weeks",
      },
    ],
  },
  "kpi-cost": {
    type: "kpi",
    topic: "warehouse cost",
    title: "Snowflake spend this month",
    subtitle: "Two new hourly models account for most of the rise",
    source: "Snowflake usage",
    metrics: [
      {
        label: "Spend",
        value: 8940,
        previous: 7245,
        compared: "by this day last month",
        unit: "money",
        higherIsBetter: false,
        trend: days({ count: 14, base: 250, amplitude: 18, drift: 6, seed: 4 }),
        trendLabel: "daily, last 14 days",
      },
    ],
  },
  "kpi-row": {
    type: "kpi",
    topic: "yesterday",
    title: "Yesterday at a glance",
    source: "fct_orders, fct_revenue · Snowflake",
    metrics: [
      { label: "Orders", value: 1985, previous: 1901 },
      { label: "Revenue", value: 61_240, previous: 59_980, unit: "money" },
      {
        label: "Refunds",
        value: 3180,
        previous: 2695,
        unit: "money",
        higherIsBetter: false,
      },
    ],
  },
  "lineage-broken": {
    type: "lineage",
    topic: "what broke",
    title: "Why the finance dashboard is empty",
    subtitle: "The break in stg_orders stops everything after it",
    source: "Ontology",
    nodes: [
      {
        id: "raw",
        label: "raw.orders",
        note: "renamed customer at 08:12",
        state: "changed",
      },
      {
        id: "stg",
        label: "stg_orders",
        note: "fails: no column customer",
        state: "broken",
      },
      {
        id: "fct",
        label: "fct_orders",
        note: "stale since 03:10",
        state: "affected",
      },
      { id: "dim", label: "dim_customers", note: "fine" },
      {
        id: "dash",
        label: "Finance revenue",
        note: "dashboard is empty",
        state: "affected",
      },
    ],
    edges: [
      ["raw", "stg"],
      ["stg", "fct"],
      ["stg", "dim"],
      ["fct", "dash"],
    ],
  },
  "lineage-impact": {
    type: "lineage",
    topic: "before a change",
    title: "Who reads raw.orders.legacy_customer_id",
    subtitle: "Four readers; dbt only knows about three",
    source: "Ontology · Code repositories",
    nodes: [
      {
        id: "col",
        label: "legacy_customer_id",
        note: "you want to drop it",
        state: "changed",
      },
      { id: "a", label: "stg_orders", note: "dbt model", state: "affected" },
      { id: "b", label: "stg_refunds", note: "dbt model", state: "affected" },
      { id: "c", label: "int_customers", note: "dbt model", state: "affected" },
      {
        id: "d",
        label: "finance_report.py",
        note: "outside dbt, lines 41-58",
        state: "affected",
      },
      {
        id: "e",
        label: "Finance report",
        note: "broke on this in March",
        state: "affected",
      },
    ],
    edges: [
      ["col", "a"],
      ["col", "b"],
      ["col", "c"],
      ["col", "d"],
      ["d", "e"],
    ],
  },
  quality: {
    type: "quality",
    topic: "billing.invoices",
    title: "38% fewer invoices than usual",
    subtitle: "Nothing upstream failed, so the source likely sent less",
    source: "Data monitors · Postgres",
    labels: Array.from({ length: 14 }, (_, index) => `${index + 1} Dec`),
    values: [
      ...days({
        count: 13,
        base: 52_000,
        amplitude: 1_800,
        drift: 120,
        seed: 3,
      }),
      33_100,
    ],
    expected: {
      low: Array.from({ length: 14 }, (_, index) => 47_500 + index * 120),
      high: Array.from({ length: 14 }, (_, index) => 57_000 + index * 120),
    },
    checks: [
      {
        label: "Rows loaded",
        value: "33,100",
        usual: "usual 51k-57k",
        failing: true,
      },
      { label: "Arrived", value: "02:24", usual: "usual by 02:30" },
      { label: "Duplicate invoice_id", value: "0", usual: "usual 0" },
    ],
  },
};
