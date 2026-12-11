/** The plans and what each includes, shared by every page that compares them. */
import { getCollection } from "astro:content";
import { cloudUrl } from "./cloud-url";
import { docsBaseUrl } from "./docs-url";

export const contactUrl = "https://github.com/northgraindata/dsui/discussions";

export const cloudPrice = { amount: "$199", period: "/mo" } as const;

export const tiers = [
  {
    id: "community",
    name: "Community",
    price: "$0",
    note: "Open source, Apache-2.0",
    cta: {
      label: "Get started",
      href: `${docsBaseUrl}/getting-started/quickstart`,
    },
    description: "For builders who want full control.",
    featured: false,
  },
  {
    id: "cloud",
    name: "Cloud",
    price: cloudPrice.amount,
    period: cloudPrice.period,
    note: "Cloud plugins and managed hosting",
    cta: { label: "Get started", href: cloudUrl("pricing") },
    contact: true,
    description: "For teams ready to hand off the operations.",
    featured: true,
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "Pricing on request",
    note: "Deployed in your cloud",
    cta: { label: "Talk to us", href: contactUrl },
    description: "For organizations with their own requirements.",
    featured: false,
  },
] as const;

// true = included, false = not included, string = shown as text.
export type Cell = boolean | string;
export type Row = {
  label: string;
  hint?: string;
  icon?: string;
  values: readonly [Cell, Cell, Cell];
};
export type Group = { title: string; rows: readonly Row[] };

const fixedGroups: readonly Group[] = [
  {
    title: "Platform",
    rows: [
      {
        label: "Workspace for your whole data stack",
        values: [true, true, true],
      },
      {
        label: "Built-in adapters",
        hint: "Airflow, ClickHouse, Dagster, dbt, DuckDB, PostgreSQL, S3-compatible and Snowflake (preview)",
        values: [true, true, true],
      },
      {
        label: "Connections encrypted with your master key",
        values: [true, true, true],
      },
    ],
  },
  {
    title: "Extensibility",
    rows: [
      { label: "Adapter SDK and Plugin SDK", values: [true, true, true] },
      {
        label: "Private adapters and plugins",
        hint: "Pulled from your own git and built on startup",
        values: [true, true, true],
      },
      {
        label: "Help building custom adapters and plugins",
        values: [false, false, true],
      },
    ],
  },
  {
    title: "Deployment",
    rows: [
      { label: "Self-hosted with npx or Docker", values: [true, true, true] },
      { label: "Managed cloud, hosted by us", values: [false, true, true] },
      {
        label: "Deployed into your AWS, Azure or GCP account",
        values: [false, false, true],
      },
      {
        label: "Data stays in your own cloud",
        values: ["Self-hosted", "Self-hosted", true],
      },
      {
        label: "Private networking to your services",
        values: [false, false, true],
      },
    ],
  },
  {
    title: "Security and access",
    rows: [
      { label: "Email and password sign-in", values: [false, true, true] },
      { label: "Role-based access by team", values: [false, true, true] },
      { label: "Single sign-on (SSO)", values: [false, false, true] },
      { label: "Audit log", values: [false, false, true] },
      { label: "Security review with your team", values: [false, false, true] },
    ],
  },
  {
    title: "Support",
    rows: [
      { label: "Documentation and GitHub issues", values: [true, true, true] },
      { label: "Email support", values: [false, true, true] },
      {
        label: "Dedicated support and onboarding",
        values: [false, false, true],
      },
      { label: "Custom contract and invoicing", values: [false, false, true] },
    ],
  },
];

/** One row per listed plugin, so the table cannot fall behind the plugin list. */
async function pluginGroup(): Promise<Group> {
  const plugins = (await getCollection("plugins")).sort(
    (a, b) =>
      Number(a.data.plan === "cloud") - Number(b.data.plan === "cloud") ||
      a.data.order - b.data.order,
  );
  return {
    title: "Plugins",
    rows: [
      ...plugins.map(({ data }): Row => {
        const open = data.plan === "open-source";
        return {
          label: data.name,
          icon: data.icon,
          hint: data.tagline,
          values: [open, true, true],
        };
      }),
      {
        label: "AI usage included",
        hint: "AI assistant, AI diagnostics and Ontology",
        values: [false, true, true],
      },
      {
        label: "Early access to new Cloud plugins",
        values: [false, true, true],
      },
    ],
  };
}

export async function pricingGroups(): Promise<readonly Group[]> {
  const [platform, ...rest] = fixedGroups;
  return [platform, await pluginGroup(), ...rest];
}
