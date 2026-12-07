/* The artifact files this connection has, as the adapter names them. */
import { everythingHealthy } from "../dagster/scenario";
import { ago } from "../shared/time";
import { generatedAt } from "./docs-data";
import { mode } from "./mode";
import { resources, tests } from "./project";
import { freshness, type Invocation, isActive, resultsOf, runs } from "./runs";

export interface Artifact {
  name: string;
  /** What DSUI shows from it. */
  gives: string;
  /** The dbt command that writes it. */
  command?: string;
  version?: string;
  size?: string;
  generated?: Date;
  run?: Invocation;
  state: "current" | "behind" | "missing";
}

const build = runs.find(
  (run) =>
    run.command === "build" &&
    !isActive(run) &&
    run.status !== "cancelled" &&
    run.target !== "ci",
);
const check = runs.find((run) => run.command === "source freshness");

export const artifacts: Artifact[] = [
  {
    name: "manifest.json",
    gives: "Catalog, lineage, SQL, tests and documentation",
    command: "dbt build, or any command that parses the project",
    version: "v12",
    size: "4.8 MB",
    generated: build?.started,
    run: build,
    state: "current",
  },
  {
    name: "run_results.json",
    gives: "Each node's status, duration, thread and error",
    command: "dbt build, run or test",
    version: "v6",
    size: "212 KB",
    generated: build?.started,
    run: build,
    state: "current",
  },
  {
    name: "catalog.json",
    gives: "Column types, row counts and table sizes",
    command: "dbt docs generate",
    version: "v1",
    size: "640 KB",
    generated: generatedAt,
    state: everythingHealthy ? "current" : "behind",
  },
  {
    name: "sources.json",
    gives: "Source freshness",
    command: "dbt source freshness",
    version: "v3",
    size: "38 KB",
    generated: check?.started,
    run: check,
    state: check ? "current" : "missing",
  },
  {
    name: "semantic_manifest.json",
    gives: "Semantic models and metrics",
    command: "dbt parse",
    size: "96 KB",
    generated: build?.started,
    run: build,
    state: "current",
  },
  {
    name: "graph_summary.json",
    gives: "Graph summary",
    state: "missing",
  },
  {
    name: "osi_document.json",
    gives: "Open Semantic Interchange document",
    state: "missing",
  },
];

export const artifactByName = new Map(
  artifacts.map((item) => [item.name, item]),
);

export const origin = (item: Artifact) =>
  item.state === "missing"
    ? "Not found"
    : mode === "cloud"
      ? item.run
        ? `From run ${item.run.id}`
        : "From the latest docs run"
      : mode === "push"
        ? "Pushed by CI"
        : `target/${item.name}`;

/** The counts worth knowing before opening the file. */
export function summaryOf(item: Artifact): [string, string][] {
  const count = (type: string) =>
    String(resources.filter((other) => other.type === type).length);
  if (item.name === "manifest.json")
    return [
      ["Models", count("model")],
      ["Tests", String(tests.length)],
      ["Sources", count("source")],
      ["Seeds", count("seed")],
      ["Snapshots", count("snapshot")],
      ["Exposures", count("exposure")],
    ];
  if (item.name === "run_results.json" && item.run) {
    const results = resultsOf(item.run);
    return [...new Set(results.map((result) => result.status))].map(
      (status) => [
        status,
        String(results.filter((result) => result.status === status).length),
      ],
    );
  }
  if (item.name === "sources.json")
    return [...new Set(freshness.map((entry) => entry.status))].map(
      (status) => [
        status,
        String(freshness.filter((entry) => entry.status === status).length),
      ],
    );
  if (item.name === "catalog.json")
    return [
      [
        "Tables and views",
        String(
          resources.filter(
            (other) =>
              ["model", "source", "seed", "snapshot"].includes(other.type) &&
              other.materialized !== "ephemeral",
          ).length,
        ),
      ],
    ];
  if (item.name === "semantic_manifest.json")
    return [
      ["Semantic models", count("semantic_model")],
      ["Metrics", count("metric")],
    ];
  return [];
}

const schemas: Record<string, string> = {
  "manifest.json": "manifest/v12",
  "run_results.json": "run-results/v6",
  "catalog.json": "catalog/v1",
  "sources.json": "sources/v3",
};

/** The start of the file, in the shape dbt's schemas give it. */
export function excerptOf(item: Artifact) {
  const schema = schemas[item.name];
  return `${JSON.stringify(
    {
      metadata: {
        ...(schema
          ? {
              dbt_schema_version: `https://schemas.getdbt.com/dbt/${schema}.json`,
            }
          : {}),
        dbt_version: "1.9.1",
        generated_at: (item.generated ?? ago(0)).toISOString(),
        invocation_id: item.run?.id ?? "7f3c2a91-4b1e",
      },
      ...(item.name === "manifest.json"
        ? {
            nodes: {
              "model.acme.fct_invoices": {
                resource_type: "model",
                name: "fct_invoices",
                schema: "marts_finance",
                config: { materialized: "incremental" },
              },
            },
          }
        : {}),
      ...(item.name === "run_results.json" && item.run
        ? {
            results: resultsOf(item.run)
              .slice(0, 2)
              .map((result) => ({
                unique_id: result.node,
                status: result.status,
                execution_time: result.seconds,
                thread_id: `Thread-${result.thread + 1}`,
              })),
          }
        : {}),
    },
    null,
    2,
  )}\n`;
}
