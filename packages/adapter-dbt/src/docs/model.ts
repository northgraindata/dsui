/*
 * What `dbt docs generate` describes beyond the graph: groups, macros,
 * metrics and semantic models from manifest.json, and table statistics from
 * catalog.json. It says what the data means, never how it last ran.
 */
import type { Project, ResourceType } from "../project.js";

type Json = Record<string, unknown>;

const record = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const number = (value: unknown) => {
  const found = typeof value === "string" ? Number(value) : value;
  return typeof found === "number" && Number.isFinite(found)
    ? found
    : undefined;
};

export type Pair = [name: string, value: string];

export interface DocTest {
  key: string;
  kind: string;
  column: string;
}

export interface DocResource {
  key: string;
  name: string;
  type: ResourceType;
  /** The folder it lives in. */
  folder: string;
  path: string;
  description: string;
  materialized: string;
  /** As the warehouse names it, without quotes; empty without a relation. */
  relation: string;
  tags: string[];
  group: string;
  deps: string[];
  columns: { name: string; type: string; description: string }[];
  tests: DocTest[];
  meta: Pair[];
  access: string;
  contract?: boolean;
  constraints: string[];
  stats?: { rows?: number; bytes?: number; modified?: string };
  exposure?: {
    type: string;
    maturity: string;
    url: string;
    owner: { name: string; email: string };
  };
  metric?: { label: string; type: string; definition: Pair[] };
  semantic?: { entities: Pair[]; dimensions: Pair[]; measures: Pair[] };
}

export interface DocGroup {
  name: string;
  owner: string;
  email: string;
}

export interface DocMacro {
  name: string;
  path: string;
  description: string;
  arguments: [name: string, type: string, description: string][];
  sql: string;
}

export interface Docs {
  projectName: string;
  adapterType: string;
  generatedAt: string;
  /** The project's own overview doc block, empty when it wrote none. */
  overview: string;
  resources: DocResource[];
  groups: DocGroup[];
  macros: DocMacro[];
}

/** Adapters name catalog statistics differently. */
function statsOf(node: Json) {
  const stats = record(node.stats);
  const first = (...names: string[]) =>
    names
      .map((name) => record(stats[name]).value)
      .find((value) => value !== undefined && value !== null);
  const rows = number(first("row_count", "num_rows", "rows"));
  const bytes = number(first("bytes", "num_bytes", "size"));
  const modified = text(first("last_modified", "last_altered"));
  return rows === undefined && bytes === undefined && !modified
    ? undefined
    : { rows, bytes, modified: modified || undefined };
}

const shown = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value);

function constraintsOf(node: Json): string[] {
  const line = (value: unknown, column?: string) => {
    const item = record(value);
    const columns = column ? [column] : list(item.columns).map(text);
    return `${text(item.type)}${columns.length ? ` (${columns.join(", ")})` : ""}`;
  };
  return [
    ...list(node.constraints).map((item) => line(item)),
    ...Object.entries(record(node.columns)).flatMap(([name, column]) =>
      list(record(column).constraints).map((item) => line(item, name)),
    ),
  ].filter(Boolean);
}

/** A measure or metric reference, as either manifest generation writes it. */
const named = (value: unknown) => text(value) || text(record(value).name);

const filterOf = (value: unknown) =>
  list(record(value).where_filters)
    .map((item) => text(record(item).where_sql_template))
    .filter(Boolean)
    .join(" and ");

function metricOf(node: Json): DocResource["metric"] {
  const params = record(node.type_params);
  const definition: Pair[] = [];
  for (const part of ["measure", "numerator", "denominator"]) {
    const name = named(params[part]);
    if (name) definition.push([part, name]);
  }
  if (text(params.expr)) definition.push(["expr", text(params.expr)]);
  const used = list(params.metrics).map(named).filter(Boolean);
  if (used.length) definition.push(["metrics", used.join(", ")]);
  const filter = filterOf(node.filter);
  if (filter) definition.push(["filter", filter]);
  return {
    label: text(node.label) || text(node.name),
    type: text(node.type),
    definition,
  };
}

function semanticOf(node: Json): DocResource["semantic"] {
  const pairs = (value: unknown, detail: (item: Json) => string): Pair[] =>
    list(value).map((entry) => {
      const item = record(entry);
      return [text(item.name), detail(item)];
    });
  return {
    entities: pairs(node.entities, (item) => text(item.type)),
    dimensions: pairs(node.dimensions, (item) => {
      const grain = text(record(item.type_params).time_granularity);
      return grain ? `${text(item.type)}, by ${grain}` : text(item.type);
    }),
    measures: pairs(
      node.measures,
      (item) => `${text(item.agg)} of ${text(item.expr) || text(item.name)}`,
    ),
  };
}

const ownerOf = (value: unknown) => {
  const owner = record(value);
  const email = list(owner.email).map(text).join(", ") || text(owner.email);
  return { name: text(owner.name) || email, email };
};

export function parseDocs(
  project: Project,
  manifest: Json,
  catalog: Json = {},
): Docs {
  const catalogued = { ...record(catalog.nodes), ...record(catalog.sources) };
  const nodes: Json = {
    ...record(manifest.nodes),
    ...record(manifest.sources),
    ...record(manifest.exposures),
    ...record(manifest.metrics),
    ...record(manifest.semantic_models),
  };
  const resources = project.resources.map((item): DocResource => {
    const node = record(nodes[item.key]);
    const config = record(node.config);
    const model = item.type === "model";
    return {
      key: item.key,
      name: item.name,
      type: item.type,
      folder: item.group,
      path: item.path,
      description: item.description,
      materialized: item.materialized,
      relation: item.relation.replace(/["`]/g, ""),
      tags: item.tags,
      group: text(node.group) || text(config.group),
      deps: item.deps,
      columns: item.columns,
      tests: project.tests
        .filter((test) => test.resource === item.key)
        .map((test) => ({
          key: test.key,
          kind: test.kind,
          column: test.column,
        })),
      meta: Object.entries({
        ...record(config.meta),
        ...record(node.meta),
      }).map(([name, value]) => [name, shown(value)]),
      access: model ? text(node.access) : "",
      contract: model
        ? record(node.contract).enforced === true ||
          record(config.contract).enforced === true
        : undefined,
      constraints: constraintsOf(node),
      stats: statsOf(record(catalogued[item.key])),
      exposure:
        item.type === "exposure"
          ? {
              type: text(node.type),
              maturity: text(node.maturity),
              url: text(node.url),
              owner: ownerOf(node.owner),
            }
          : undefined,
      metric: item.type === "metric" ? metricOf(node) : undefined,
      semantic: item.type === "semantic_model" ? semanticOf(node) : undefined,
    };
  });
  return {
    projectName: project.name,
    adapterType: project.adapterType,
    generatedAt: project.generatedAt,
    overview: project.overview,
    resources,
    groups: Object.values(record(manifest.groups)).map((value) => {
      const group = record(value);
      const owner = ownerOf(group.owner);
      return {
        name: text(group.name),
        owner: owner.name || text(group.name),
        email: owner.email,
      };
    }),
    // dbt and its packages bring hundreds of macros; these are the project's.
    macros: Object.values(record(manifest.macros))
      .map(record)
      .filter((macro) => text(macro.package_name) === project.name)
      .map((macro) => ({
        name: text(macro.name),
        path: text(macro.original_file_path),
        description: text(macro.description),
        arguments: list(macro.arguments).map((value) => {
          const item = record(value);
          return [text(item.name), text(item.type), text(item.description)] as [
            string,
            string,
            string,
          ];
        }),
        sql: text(macro.macro_sql),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}
