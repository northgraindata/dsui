/*
 * What dbt's artifacts say, in the shape every page reads. Local and pushed
 * projects read the files; dbt Cloud downloads the same ones from a run.
 * Checked against artifacts dbt 1.12 wrote (manifest v12).
 */

type Json = Record<string, unknown>;

const record = (value: unknown): Json =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
const text = (value: unknown) => (typeof value === "string" ? value : "");
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const words = (value: unknown) => list(value).map(text).filter(Boolean);
const number = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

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
  /** The warehouse's type from catalog.json, or the one declared. */
  type: string;
  description: string;
}

export interface Resource {
  /** dbt's unique_id. */
  key: string;
  /** As people say it; a source's table keeps its source's name. */
  name: string;
  type: ResourceType;
  /** The folder it lives in, which groups the graph. */
  group: string;
  materialized: string;
  database: string;
  schema: string;
  /** The quoted name a statement uses, where it has a relation. */
  relation: string;
  path: string;
  description: string;
  tags: string[];
  owner: string;
  deps: string[];
  columns: Column[];
  sql: string;
  compiledSql: string;
}

export interface DataTest {
  key: string;
  name: string;
  /** The generic test's name, or "singular" for a test that is its own SQL. */
  kind: string;
  /** The resource it checks. */
  resource: string;
  column: string;
  severity: "error" | "warn";
  tags: string[];
  path: string;
  /** The query that returns the failing rows, once dbt has compiled it. */
  compiledSql: string;
  deps: string[];
}

export interface Project {
  name: string;
  generatedAt: string;
  dbtVersion: string;
  adapterType: string;
  resources: Resource[];
  tests: DataTest[];
  /** The project's own `__overview__` doc block. */
  overview: string;
}

const TYPES = new Set(["model", "seed", "snapshot"]);

/** The folder below the kind's own, such as `marts/finance`. */
function groupOf(node: Json, type: ResourceType): string {
  if (type === "source") return `sources/${text(node.source_name)}`;
  const folders = words(node.fqn).slice(1, -1);
  return folders.length ? folders.join("/") : `${type}s`;
}

function columnsOf(node: Json, catalog: Json): Column[] {
  const declared = record(node.columns);
  const described = new Map(
    Object.entries(declared).map(([name, value]) => [
      name.toLowerCase(),
      record(value),
    ]),
  );
  const found = Object.values(record(catalog.columns))
    .map(record)
    .sort((a, b) => (number(a.index) ?? 0) - (number(b.index) ?? 0));
  // The catalog lists what the warehouse has; without it, what was declared.
  if (found.length)
    return found.map((column) => ({
      name: text(column.name),
      type: text(column.type),
      description:
        text(described.get(text(column.name).toLowerCase())?.description) ||
        text(column.comment),
    }));
  return Object.entries(declared).map(([name, value]) => ({
    name,
    type: text(record(value).data_type),
    description: text(record(value).description),
  }));
}

function resourceOf(
  key: string,
  node: Json,
  type: ResourceType,
  catalog: Json,
): Resource {
  const config = record(node.config);
  const meta = { ...record(config.meta), ...record(node.meta) };
  const owner = record(node.owner);
  return {
    key,
    name:
      type === "source"
        ? `${text(node.source_name)}.${text(node.name)}`
        : text(node.name),
    type,
    group: groupOf(node, type),
    materialized: type === "model" ? text(config.materialized) : "",
    database: text(node.database),
    schema: text(node.schema),
    relation: text(node.relation_name),
    path: text(node.original_file_path),
    description: text(node.description),
    tags: words(node.tags),
    owner: text(owner.name) || text(owner.email) || text(meta.owner),
    deps: words(record(node.depends_on).nodes),
    columns: columnsOf(node, catalog),
    sql: text(node.raw_code),
    compiledSql: text(node.compiled_code).trim(),
  };
}

function testOf(key: string, node: Json): DataTest {
  const metadata = record(node.test_metadata);
  const deps = words(record(node.depends_on).nodes);
  const name = text(metadata.name);
  return {
    key,
    name: text(node.name),
    kind: name || "singular",
    // A relationships test depends on both ends; it belongs to the one it is
    // attached to.
    resource: text(node.attached_node) || (deps.at(-1) ?? ""),
    column: text(node.column_name),
    severity:
      text(record(node.config).severity).toLowerCase() === "warn"
        ? "warn"
        : "error",
    tags: words(node.tags),
    path: text(node.original_file_path),
    compiledSql: text(node.compiled_code).trim(),
    deps,
  };
}

export function parseProject(manifest: Json, catalog: Json = {}): Project {
  const metadata = record(manifest.metadata);
  const catalogued = { ...record(catalog.nodes), ...record(catalog.sources) };
  const resources: Resource[] = [];
  const tests: DataTest[] = [];
  const add = (key: string, node: Json, type: ResourceType) =>
    resources.push(resourceOf(key, node, type, record(catalogued[key])));
  for (const [key, value] of Object.entries(record(manifest.nodes))) {
    const node = record(value);
    const type = text(node.resource_type);
    if (type === "test") tests.push(testOf(key, node));
    else if (TYPES.has(type)) add(key, node, type as ResourceType);
  }
  for (const [section, type] of [
    ["sources", "source"],
    ["exposures", "exposure"],
    ["semantic_models", "semantic_model"],
    ["metrics", "metric"],
  ] as const)
    for (const [key, value] of Object.entries(record(manifest[section])))
      add(key, record(value), type);
  const name = text(metadata.project_name);
  const overview = record(record(manifest.docs)[`doc.${name}.__overview__`]);
  return {
    name,
    generatedAt: text(metadata.generated_at),
    dbtVersion: text(metadata.dbt_version),
    adapterType: text(metadata.adapter_type),
    resources: resources.sort((a, b) => a.name.localeCompare(b.name)),
    tests: tests.sort((a, b) => a.name.localeCompare(b.name)),
    overview: text(overview.block_contents),
  };
}

export type ResultStatus =
  | "success"
  | "error"
  | "pass"
  | "fail"
  | "warn"
  | "skipped";

export interface Result {
  /** A resource's or a test's unique id. */
  node: string;
  status: ResultStatus;
  /** The worker thread's number, from 1. */
  thread: number;
  /** Seconds after the run started, and how long it took. */
  from: number;
  seconds: number;
  message: string;
  failures?: number;
  rows?: number;
}

export interface Invocation {
  id: string;
  /** `build`, `run`, `test` and so on, as dbt was called. */
  command: string;
  select: string;
  target: string;
  threads: number;
  status: "success" | "error";
  startedAt: string;
  seconds: number;
  fullRefresh: boolean;
  dbtVersion: string;
  results: Result[];
}

const STATUSES: Record<string, ResultStatus> = {
  success: "success",
  error: "error",
  "runtime error": "error",
  pass: "pass",
  fail: "fail",
  warn: "warn",
  skipped: "skipped",
  "partial success": "warn",
};

/** `Thread-2 (worker)` is the second worker. */
const threadOf = (value: unknown) =>
  Number(/(\d+)/.exec(text(value))?.[1] ?? 1);

function startOf(result: Json): number | undefined {
  const times = list(result.timing)
    .map((step) => Date.parse(text(record(step).started_at)))
    .filter(Number.isFinite);
  return times.length ? Math.min(...times) : undefined;
}

export function parseInvocation(data: Json): Invocation {
  const metadata = record(data.metadata);
  const args = record(data.args);
  const raw = list(data.results).map(record);
  const seconds = number(data.elapsed_time) ?? 0;
  const generated = Date.parse(text(metadata.generated_at));
  const invoked = Date.parse(text(metadata.invocation_started_at));
  const first = Math.min(
    ...raw.map(startOf).filter((at): at is number => at !== undefined),
  );
  // Older artifacts do not say when the run began.
  const started = Number.isFinite(invoked)
    ? invoked
    : Number.isFinite(first)
      ? first
      : generated - seconds * 1000;
  const results = raw.map((item): Result => {
    const at = startOf(item);
    return {
      node: text(item.unique_id),
      status: STATUSES[text(item.status).toLowerCase()] ?? "error",
      thread: threadOf(item.thread_id),
      from: at === undefined ? 0 : Math.max(0, (at - started) / 1000),
      seconds: number(item.execution_time) ?? 0,
      message: text(item.message),
      failures: number(item.failures),
      rows: number(record(item.adapter_response).rows_affected),
    };
  });
  const which = text(args.which);
  return {
    id: text(metadata.invocation_id),
    command: which === "freshness" ? "source freshness" : which,
    select: words(args.select).join(" "),
    target: text(args.target),
    threads:
      number(args.threads) ??
      Math.max(1, ...results.map((result) => result.thread)),
    status: results.some(
      (result) => result.status === "error" || result.status === "fail",
    )
      ? "error"
      : "success",
    startedAt: Number.isFinite(started) ? new Date(started).toISOString() : "",
    seconds,
    fullRefresh: args.full_refresh === true,
    dbtVersion: text(metadata.dbt_version),
    results,
  };
}

export interface Freshness {
  source: string;
  status: "pass" | "warn" | "error" | "runtime error";
  loadedAt: string;
  checkedAt: string;
  warnHours?: number;
  errorHours?: number;
  error: string;
}

const PERIOD_HOURS: Record<string, number> = {
  minute: 1 / 60,
  hour: 1,
  day: 24,
};

function hoursOf(value: unknown): number | undefined {
  const limit = record(value);
  const count = number(limit.count);
  const hours = PERIOD_HOURS[text(limit.period)];
  return count === undefined || hours === undefined ? undefined : count * hours;
}

export function parseFreshness(data: Json): Freshness[] {
  return list(data.results)
    .map(record)
    .map((item) => {
      const status = text(item.status).toLowerCase();
      const criteria = record(item.criteria);
      return {
        source: text(item.unique_id),
        status:
          status === "pass" || status === "warn" || status === "error"
            ? status
            : "runtime error",
        loadedAt: text(item.max_loaded_at),
        checkedAt: text(item.snapshotted_at),
        warnHours: hoursOf(criteria.warn_after),
        errorHours: hoursOf(criteria.error_after),
        error: text(item.error),
      };
    });
}
