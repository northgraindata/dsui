import { open, realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import type { PluginStorage } from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import type {
  Coverage,
  DexIncident,
  DriftAxes,
  Incident,
  MetricDetail,
  OutputCommand,
  SpendRow,
  TableDetail,
} from "./contract.js";
import { readOutput } from "./outputs.js";
import { listRuns } from "./runs.js";

const LOOKBACK = 50;

/** The data of the newest run that kept this command's JSON. */
export function latestData(
  storage: PluginStorage,
  projectId: string,
  command: OutputCommand,
): { runId: string; data: unknown } | null {
  for (const run of listRuns(storage, projectId, LOOKBACK)) {
    const output = readOutput(storage, projectId, run.id, command);
    if (output?.state !== "available" || output.json === null) continue;
    try {
      const envelope = z
        .object({ data: z.unknown() })
        .parse(JSON.parse(output.json));
      return { runId: run.id, data: envelope.data };
    } catch {
      // A stored response that does not parse is skipped, not fatal.
    }
  }
  return null;
}

const columnSchema = z.object({
  name: z.string(),
  data_type: z.string().nullish(),
  role: z.string().nullish(),
  pii: z.unknown().optional(),
});
const objectSchema = z.object({
  identifier: z.string(),
  object_type: z.string().nullish(),
  row_count: z.number().nullish(),
  grain: z.array(z.string()).nullish(),
  candidate_key: z.array(z.string()).nullish(),
  columns: z.array(columnSchema).default([]),
  elided_column_count: z.number().default(0),
  pii_column_count: z.number().default(0),
  data_quality: z.array(z.string()).default([]),
  profiled_at: z.string().nullish(),
});
const mapSchema = z.object({ objects: z.array(objectSchema).default([]) });

/** What the last `explore map` knew about one table or view. */
export function tableDetail(
  storage: PluginStorage,
  projectId: string,
  identifier: string,
): TableDetail | null {
  const latest = latestData(storage, projectId, "map");
  const parsed = mapSchema.safeParse(latest?.data);
  if (!latest || !parsed.success) return null;
  const object = parsed.data.objects.find(
    (item) => item.identifier === identifier,
  );
  if (!object) return null;
  return {
    identifier: object.identifier,
    objectType: object.object_type ?? null,
    rowCount: object.row_count ?? null,
    grain: object.grain ?? object.candidate_key ?? [],
    columns: object.columns.map((column) => ({
      name: column.name,
      dataType: column.data_type ?? null,
      role: column.role ?? null,
    })),
    hiddenColumns: object.elided_column_count,
    piiColumns: object.pii_column_count,
    notes: object.data_quality,
    profiledAt: object.profiled_at ?? null,
    runId: latest.runId,
  };
}

const AXES = ["schema", "volume", "grain", "semantic"] as const;
const driftSchema = z.object({
  axes: z
    .record(
      z.object({
        run_at: z.string().nullish(),
        finding_count: z.number().default(0),
        findings: z
          .array(
            z.object({
              code: z.string(),
              identifier: z.string().nullish(),
              column: z.string().nullish(),
              severity: z.string(),
              detail: z.string(),
            }),
          )
          .default([]),
      }),
    )
    .default({}),
});

/** Drift per axis from the last `maintain check`. */
export function driftAxes(
  storage: PluginStorage,
  projectId: string,
): DriftAxes {
  const parsed = driftSchema.safeParse(
    latestData(storage, projectId, "drift")?.data,
  );
  if (!parsed.success) return { checked: false, axes: [] };
  const { axes } = parsed.data;
  return {
    checked: AXES.some((axis) => axes[axis]),
    axes: AXES.map((axis) => {
      const found = axes[axis];
      const worst = found?.findings[0];
      return {
        axis,
        count: found?.finding_count ?? 0,
        first: worst
          ? {
              identifier: worst.identifier ?? null,
              column: worst.column ?? null,
              detail: worst.detail,
            }
          : null,
      };
    }),
  };
}

/**
 * Failing stretches of the check history: one opens with the first failing
 * check and closes with the first one that passes. Partial checks are skipped.
 */
export function incidentsOf(
  storage: PluginStorage,
  projectId: string,
): Incident[] {
  const runs = listRuns(storage, projectId, 200)
    .filter((run) => run.finishedAt)
    .filter((run) => run.status !== "partial")
    .reverse();
  const incidents: Incident[] = [];
  let current: Incident | undefined;
  for (const run of runs) {
    const failing = run.status === "issues" || run.status === "incomplete";
    if (failing) {
      if (!current) {
        current = {
          id: run.id,
          openedAt: run.startedAt ?? run.createdAt,
          closedAt: null,
          checks: 0,
          problems: 0,
          summary: run.message,
        };
        incidents.push(current);
      }
      current.checks += 1;
      current.problems = Math.max(current.problems, run.problemCount);
    } else if (current) {
      current.closedAt = run.finishedAt ?? run.createdAt;
      current = undefined;
    }
  }
  return incidents.reverse();
}

const MAX_LEDGER_BYTES = 2 * 1024 * 1024;
const ledgerLine = z.object({
  entry: z.string(),
  command: z.string().optional(),
  billed_bytes: z.number().optional(),
  billed_seconds: z.number().optional(),
});

/** Settled warehouse spend from Dex's own ledger, by command. */
export async function spendOf(projectPath: string): Promise<SpendRow[]> {
  let text: string;
  try {
    const root = await realpath(projectPath);
    const file = await realpath(join(root, ".dex", "spend.jsonl"));
    if (!file.startsWith(`${root}${sep}`)) return [];
    const size = (await stat(file)).size;
    const handle = await open(file, "r");
    try {
      // The newest entries are at the end; a huge ledger shows only those.
      const length = Math.min(size, MAX_LEDGER_BYTES);
      const buffer = Buffer.alloc(length);
      await handle.read(buffer, 0, length, size - length);
      text = buffer.toString("utf8");
    } finally {
      await handle.close();
    }
  } catch {
    return [];
  }
  const totals = new Map<
    string,
    { settlements: number; billedBytes: number; billedSeconds: number }
  >();
  for (const line of text.split("\n")) {
    try {
      const entry = ledgerLine.parse(JSON.parse(line));
      if (entry.entry !== "settlement") continue;
      const key = entry.command ?? "unknown";
      const total = totals.get(key) ?? {
        settlements: 0,
        billedBytes: 0,
        billedSeconds: 0,
      };
      total.settlements += 1;
      total.billedBytes += entry.billed_bytes ?? 0;
      total.billedSeconds += entry.billed_seconds ?? 0;
      totals.set(key, total);
    } catch {
      // A partial first line or a stray line is skipped.
    }
  }
  return [...totals].map(([command, total]) => ({ command, ...total }));
}

/** The `connector:` the project's Dex configuration names, if any. */
export async function connectorOf(projectPath: string): Promise<string | null> {
  try {
    const root = await realpath(projectPath);
    const file = await realpath(join(root, ".dex", "config.yml"));
    if (!file.startsWith(`${root}${sep}`)) return null;
    const handle = await open(file, "r");
    try {
      const buffer = Buffer.alloc(8192);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      const match = /^connector:\s*["']?([A-Za-z0-9_-]+)/m.exec(
        buffer.toString("utf8", 0, bytesRead),
      );
      return match?.[1] ?? null;
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

const ratio = z
  .object({ numerator: z.number(), denominator: z.number() })
  .catch({ numerator: 0, denominator: 0 });
const coverageData = z.object({
  summary: z.object({
    models: z.object({ with_own_tests: ratio, columns_asserted: ratio }),
    sources: z.object({ with_own_tests: ratio }),
    tests: z.object({
      by_last_run: z.record(z.number()).default({}),
    }),
  }),
  last_run: z.object({ generated_at: z.string().nullish() }).nullish(),
  models: z.array(z.unknown()).default([]),
  sources: z.array(z.unknown()).default([]),
});
const coverageItem = z.object({
  name: z.string(),
  resource_type: z.string(),
  tested: z.boolean(),
  tests: z.array(z.object({ last_run: z.string() })).default([]),
  columns: z
    .object({ unasserted: z.array(z.string()).default([]) })
    .default({}),
});

/** How much of the project its dbt tests cover, from `maintain coverage`. */
export function coverageOf(
  storage: PluginStorage,
  projectId: string,
): Coverage | null {
  const found = latestData(storage, projectId, "coverage");
  const parsed = coverageData.safeParse(found?.data);
  if (!parsed.success) return null;
  const { summary } = parsed.data;
  const by = summary.tests.by_last_run;
  const pass = by.pass ?? 0;
  const fail = by.fail ?? 0;
  const items = [...parsed.data.models, ...parsed.data.sources].flatMap(
    (raw) => {
      const item = coverageItem.safeParse(raw);
      return item.success
        ? [
            {
              name: item.data.name,
              kind: item.data.resource_type,
              tested: item.data.tested,
              tests: item.data.tests.length,
              failing: item.data.tests.filter(
                (test) => test.last_run === "fail",
              ).length,
              unassertedColumns: item.data.columns.unasserted,
            },
          ]
        : [];
    },
  );
  return {
    lastRun: parsed.data.last_run?.generated_at ?? null,
    models: summary.models.with_own_tests,
    columns: summary.models.columns_asserted,
    sources: summary.sources.with_own_tests,
    tests: {
      pass,
      fail,
      other:
        Object.values(by).reduce((sum, count) => sum + count, 0) - pass - fail,
    },
    items,
  };
}

const metricsData = z.object({
  metrics: z
    .array(
      z.object({
        name: z.string(),
        type: z.string(),
        label: z.string().nullish(),
        description: z.string().nullish(),
        composition: z.record(z.unknown()).nullish(),
        dimensions: z.array(z.string()).default([]),
        semantic_models: z.array(z.string()).default([]),
        input_measures: z.array(z.string()).default([]),
        queryable_granularities: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  measures: z
    .array(
      z.object({
        name: z.string(),
        agg: z.string().nullish(),
        expr: z.string().nullish(),
      }),
    )
    .default([]),
});

/** One metric from the last `explore semantic list`, with its inputs. */
export function metricDetail(
  storage: PluginStorage,
  projectId: string,
  name: string,
): MetricDetail | null {
  const parsed = metricsData.safeParse(
    latestData(storage, projectId, "semantic")?.data,
  );
  const metric = parsed.success
    ? parsed.data.metrics.find((item) => item.name === name)
    : undefined;
  if (!parsed.success || !metric) return null;
  return {
    name: metric.name,
    type: metric.type,
    label: metric.label ?? "",
    description: metric.description ?? "",
    composition: Object.entries(metric.composition ?? {}).map(
      ([role, value]) => ({ role, value: String(value) }),
    ),
    dimensions: metric.dimensions,
    granularities: metric.queryable_granularities,
    semanticModels: metric.semantic_models,
    measures: parsed.data.measures
      .filter((measure) => metric.input_measures.includes(measure.name))
      .map((measure) => ({
        name: measure.name,
        agg: measure.agg ?? "",
        expr: measure.expr ?? "",
      })),
  };
}

const observed = z
  .union([
    z.string(),
    z.object({ at: z.string().nullish() }).transform((value) => value.at),
  ])
  .nullish();
const dexIncidentsData = z.object({
  incidents: z
    .array(
      z.object({
        subject: z.object({ kind: z.string(), key: z.string() }),
        severity: z.string().nullish(),
        state: z.string(),
        first_observed: observed,
        last_observed: observed,
        tests: z.array(z.string()).default([]),
        opening_source: z.string().nullish(),
      }),
    )
    .default([]),
});

/** Incidents Dex found itself in dbt results and Elementary, newest first. */
export function dexIncidentsOf(
  storage: PluginStorage,
  projectId: string,
): DexIncident[] {
  const parsed = dexIncidentsData.safeParse(
    latestData(storage, projectId, "incidents")?.data,
  );
  if (!parsed.success) return [];
  return parsed.data.incidents.map((incident) => ({
    subject: incident.subject.key,
    severity: incident.severity ?? "",
    state: incident.state,
    firstObserved:
      incident.first_observed && incident.first_observed !== "unknown"
        ? incident.first_observed
        : null,
    lastObserved: incident.last_observed ?? null,
    tests: incident.tests,
    source: incident.opening_source ?? "",
  }));
}
