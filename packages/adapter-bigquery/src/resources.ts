import {
  defineResource,
  type Page,
  pageInput,
  poll,
  type WorkbenchSchema,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { Job, Table } from "./client.js";
import type { BigQueryContext } from "./context.js";
import { dollars, queryCost } from "./money.js";
import { bytes, count, flatten, isoTime, millis, records } from "./values.js";

const JOBS_READ = 500;

export const KINDS: Record<string, string> = {
  TABLE: "Table",
  VIEW: "View",
  MATERIALIZED_VIEW: "Materialized view",
  EXTERNAL: "External table",
  SNAPSHOT: "Snapshot",
  CLONE: "Clone",
  FUNCTION: "Function",
  PROCEDURE: "Procedure",
  MODEL: "Model",
};

const ICONS: Record<string, string> = {
  TABLE: "table",
  VIEW: "eye",
  MATERIALIZED_VIEW: "table",
  EXTERNAL: "external",
  SNAPSHOT: "clock",
  CLONE: "table",
  FUNCTION: "sql",
  PROCEDURE: "sql",
  MODEL: "bolt",
};

export function jobStatus(job: Job): [label: string, tone: string] {
  const state = job.status?.state ?? job.state;
  if (job.status?.errorResult) return ["Failed", "unavailable"];
  if (state === "RUNNING") return ["Running", "info"];
  if (state === "PENDING") return ["Pending", "degraded"];
  return ["Succeeded", "healthy"];
}

function jobTimes(job: Job) {
  const stats = job.statistics;
  const started = Number(stats?.startTime ?? stats?.creationTime ?? 0);
  const ended = Number(stats?.endTime ?? Date.now());
  return { started, ms: started ? Math.max(0, ended - started) : 0 };
}

/** Which tool sent it, from what each leaves on its jobs. */
export function jobSource(job: Job): string {
  const id = job.jobReference.jobId;
  const sql = job.configuration?.query?.query ?? "";
  if (id.startsWith("scheduled_query")) return "Scheduled";
  if (
    job.configuration?.labels?.dbt_invocation_id ||
    sql.includes('"app": "dbt"')
  )
    return "dbt";
  if (sql.startsWith("-- Looker")) return "Looker";
  if (id.startsWith("bquxjob")) return "Console";
  return "API";
}

export function jobRow(job: Job) {
  const [status, statusTone] = jobStatus(job);
  const { started, ms } = jobTimes(job);
  const query = job.statistics?.query;
  return {
    id: job.jobReference.jobId,
    status,
    statusTone,
    startedAt: started ? new Date(started).toISOString() : null,
    sql: (job.configuration?.query?.query ?? "").replace(/\s+/g, " "),
    detail: job.status?.errorResult?.message ?? "",
    user: job.user_email ?? "",
    source: jobSource(job),
    cost: query?.totalBytesBilled
      ? dollars(queryCost(Number(query.totalBytesBilled)))
      : "",
    duration: millis(ms),
    billed: query?.cacheHit
      ? "Cached"
      : query?.totalBytesBilled
        ? bytes(Number(query.totalBytesBilled))
        : "-",
    canCancel: job.status?.state !== "DONE",
  };
}

export const queriesPage = defineResource({
  id: "queries-page",
  input: pageInput.extend({
    show: z.string().default(""),
    user: z.string().default(""),
    source: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, show, user, source },
    ctx: BigQueryContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const { jobs, ownOnly } = await ctx.client.jobs(JOBS_READ);
    const queries = jobs.filter((job) => job.configuration?.query);
    const needle = search.trim().toLowerCase();
    const rows = queries.map(jobRow).filter((row) => {
      if (show === "running" && !row.canCancel) return false;
      if (show === "failed" && row.status !== "Failed") return false;
      if (user && row.user !== user) return false;
      if (source && row.source !== source) return false;
      return `${row.id} ${row.sql}`.toLowerCase().includes(needle);
    });
    return {
      items: rows.slice(offset, offset + limit),
      total: rows.length,
      choices: {
        user: ownOnly
          ? []
          : [...new Set(queries.map((job) => job.user_email ?? ""))]
              .filter(Boolean)
              .sort(),
        source: [...new Set(queries.map(jobSource))].sort(),
      },
    };
  },
  refresh: poll("10s"),
});

const jobInput = z.object({ jobId: z.string().min(1) });

/** The stages BigQuery blames, in its own terms. */
export function insights(job: Job): string[] {
  const found =
    job.statistics?.query?.performanceInsights
      ?.stagePerformanceStandaloneInsights ?? [];
  return found.flatMap((entry) => [
    ...(entry.slotContention
      ? [`Stage ${entry.stageId}: waited for slots`]
      : []),
    ...(entry.insufficientShuffleQuota
      ? [`Stage ${entry.stageId}: not enough shuffle quota`]
      : []),
  ]);
}

export const queryDetail = defineResource({
  id: "query-detail",
  input: jobInput,
  query: async ({ jobId }, ctx: BigQueryContext) => {
    const job = await ctx.client.job(jobId);
    const query = job.statistics?.query;
    const row = jobRow(job);
    return {
      status: row.status,
      started: row.startedAt ?? "-",
      user: row.user || "-",
      duration: row.duration,
      processed: bytes(Number(query?.totalBytesProcessed ?? 0)),
      billed: row.billed,
      slotTime: millis(Number(job.statistics?.totalSlotMs ?? 0)),
      error: job.status?.errorResult?.message ?? "-",
      slow: insights(job).join(". ") || "-",
    };
  },
});

/** Runs of the same text, which `jobs.list` shows next to one another. */
async function sameText(ctx: BigQueryContext, jobId: string) {
  const [job, { jobs }] = await Promise.all([
    ctx.client.job(jobId),
    ctx.client.jobs(JOBS_READ),
  ]);
  const text = job.configuration?.query?.query;
  return jobs.filter(
    (other) =>
      other.configuration?.query?.query === text &&
      other.status?.state === "DONE" &&
      !other.status.errorResult,
  );
}

export const queryRuns = defineResource({
  id: "query-runs",
  input: jobInput,
  query: async ({ jobId }, ctx: BigQueryContext) =>
    (await sameText(ctx, jobId))
      .map((job) => {
        const { started, ms } = jobTimes(job);
        return { time: started, value: ms / 1000 };
      })
      .sort((a, b) => a.time - b.time),
});

export const queryTiles = defineResource({
  id: "query-tiles",
  input: jobInput,
  query: async ({ jobId }, ctx: BigQueryContext) => {
    const job = await ctx.client.job(jobId);
    const row = jobRow(job);
    const query = job.statistics?.query;
    const last = query?.queryPlan?.at(-1);
    return [
      {
        tiles: [
          { label: "Duration", value: row.duration },
          { label: "Cost on demand", value: row.cost || "-" },
          {
            label: "Processed",
            value: bytes(Number(query?.totalBytesProcessed ?? 0)),
          },
          {
            label: "Slot time",
            value: millis(Number(job.statistics?.totalSlotMs ?? 0)),
          },
          { label: "Rows", value: count(Number(last?.recordsWritten ?? 0)) },
        ],
      },
    ];
  },
});

export const queryText = defineResource({
  id: "query-text",
  input: jobInput,
  query: async ({ jobId }, ctx: BigQueryContext) => {
    const job = await ctx.client.job(jobId);
    const text = job.configuration?.query?.query ?? "";
    const error = job.status?.errorResult?.message;
    return [
      {
        text,
        open: `/sql?sql=${encodeURIComponent(text)}`,
        notes: [
          ...(error ? [{ title: "Failed", message: error }] : []),
          ...insights(job).map((message) => ({ title: "Slow", message })),
        ],
      },
    ];
  },
});

export const queryStages = defineResource({
  id: "query-stages",
  input: jobInput,
  query: async ({ jobId }, ctx: BigQueryContext) =>
    ((await ctx.client.job(jobId)).statistics?.query?.queryPlan ?? []).map(
      (stage) => ({
        name: stage.name,
        read: count(Number(stage.recordsRead ?? 0)),
        written: count(Number(stage.recordsWritten ?? 0)),
        slotTime: millis(Number(stage.slotMs ?? 0)),
        spilled: Number(stage.shuffleOutputBytesSpilled ?? 0)
          ? bytes(Number(stage.shuffleOutputBytesSpilled))
          : "-",
      }),
    ),
});

/** `project.dataset.table`, as catalog links name an object. */
const objectInput = z.object({
  dataset: z.string().min(1),
  table: z.string().min(1),
});

export const catalogPage = defineResource({
  id: "catalog-page",
  input: pageInput.extend({
    dataset: z.string().default(""),
    kind: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, dataset, kind },
    ctx: BigQueryContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const datasets = await ctx.client.datasets();
    const listed = (
      await Promise.all(
        (dataset ? [dataset] : datasets).map(async (id) => {
          const [tables, routines, models] = await Promise.all([
            ctx.client.tables(id),
            ctx.client.routines(id),
            ctx.client.models(id),
          ]);
          return [
            ...tables.map((entry) => ({
              dataset: id,
              name: entry.tableReference.tableId,
              type: entry.type,
              altered: undefined as string | undefined,
            })),
            ...routines.map((entry) => ({
              dataset: id,
              name: entry.routineReference.routineId,
              type:
                entry.routineType === "PROCEDURE" ? "PROCEDURE" : "FUNCTION",
              altered: entry.lastModifiedTime,
            })),
            ...models.map((entry) => ({
              dataset: id,
              name: entry.modelReference.modelId,
              type: "MODEL",
              altered: entry.lastModifiedTime,
            })),
          ];
        }),
      )
    ).flat();
    const needle = search.trim().toLowerCase();
    const rows = listed.filter(
      (entry) =>
        (!kind || entry.type === kind) &&
        `${entry.dataset}.${entry.name}`.toLowerCase().includes(needle),
    );
    // Rows and size need one request per table, so only the page asks.
    const items = await Promise.all(
      rows.slice(offset, offset + limit).map(async (entry) => {
        const stored = !["FUNCTION", "PROCEDURE", "MODEL"].includes(entry.type);
        const found = stored
          ? await ctx.client.table(entry.dataset, entry.name)
          : undefined;
        const id = `${ctx.config.projectId}.${entry.dataset}.${entry.name}`;
        return {
          id,
          path: `/${stored ? "catalog" : entry.type === "MODEL" ? "models" : "routines"}/${id}`,
          name: entry.name,
          dataset: entry.dataset,
          icon: ICONS[entry.type] ?? "table",
          kind: KINDS[entry.type] ?? entry.type,
          rows: found?.numRows ? count(Number(found.numRows)) : "-",
          size: found?.numBytes ? bytes(Number(found.numBytes)) : "-",
          partitioned: (found && partitionedBy(found)) ?? "-",
          clustered: found?.clustering?.fields.join(", ") ?? "-",
          altered: isoTime(found?.lastModifiedTime ?? entry.altered),
        };
      }),
    );
    return {
      items,
      total: rows.length,
      choices: { dataset: datasets },
    };
  },
  refresh: poll("60s"),
});

const partitionedBy = (table: Table) =>
  table.rangePartitioning?.field ??
  (table.timePartitioning
    ? (table.timePartitioning.field ?? "_PARTITIONTIME")
    : undefined);

/** Up to two values of a column, from rows that are free to read. */
function examples(rows: Record<string, unknown>[], path: string) {
  const found = rows.flatMap((row) =>
    path
      .split(".")
      .reduce<unknown[]>(
        (values, key) =>
          values.flatMap((value) =>
            [(value as Record<string, unknown> | null)?.[key]].flat(),
          ),
        [row],
      ),
  );
  return [
    ...new Set(
      found
        .filter((value) => value !== null && value !== undefined)
        .map((value) => (typeof value === "object" ? "{…}" : String(value))),
    ),
  ]
    .slice(0, 2)
    .join(" · ");
}

const freeRows = async (
  ctx: BigQueryContext,
  dataset: string,
  table: string,
  found: Table,
  limit: number,
) =>
  found.type === "TABLE" || found.type === "SNAPSHOT"
    ? records(
        found.schema?.fields ?? [],
        await ctx.client.rows(dataset, table, limit),
      )
    : undefined;

export const columns = defineResource({
  id: "columns",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) => {
    const found = await ctx.client.table(dataset, table);
    const rows = (await freeRows(ctx, dataset, table, found, 20)) ?? [];
    return flatten(found.schema?.fields ?? []).map((column) => ({
      ...column,
      examples: examples(rows, column.name),
    }));
  },
});

export const previewRows = defineResource({
  id: "preview-rows",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) => {
    const found = await ctx.client.table(dataset, table);
    const rows = await freeRows(ctx, dataset, table, found, 100);
    if (!rows)
      throw new Error(
        "Showing rows of this object needs a query, which BigQuery bills. Open it in SQL.",
      );
    return rows;
  },
});

export const tableDetails = defineResource({
  id: "table-details",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) => {
    const found = await ctx.client.table(dataset, table);
    return {
      type: KINDS[found.type] ?? found.type,
      partitionedBy: partitionedBy(found) ?? "-",
      requiresPartitionFilter: found.requirePartitionFilter ? "Yes" : "No",
      clusteredBy: found.clustering?.fields.join(", ") ?? "-",
      size: found.numBytes ? bytes(Number(found.numBytes)) : "-",
      expires: isoTime(found.expirationTime) ?? "Never",
      lastAltered: isoTime(found.lastModifiedTime) ?? "-",
      description: found.description ?? "-",
    };
  },
});

export const tableDdl = defineResource({
  id: "table-ddl",
  input: objectInput,
  query: async ({ dataset, table }, ctx: BigQueryContext) => {
    const found = await ctx.client.table(dataset, table);
    const name = `\`${ctx.config.projectId}.${dataset}.${table}\``;
    const view = found.view ?? found.materializedView;
    const fields = (found.schema?.fields ?? [])
      .map(
        (field) =>
          `  ${field.name} ${field.mode === "REPEATED" ? `ARRAY<${field.type}>` : field.type}${field.mode === "REQUIRED" ? " NOT NULL" : ""}`,
      )
      .join(",\n");
    // Rebuilt from the table's metadata: the stored DDL needs a billed query.
    const statement = {
      ddl: view
        ? `CREATE ${found.materializedView ? "MATERIALIZED VIEW" : "VIEW"} ${name} AS\n${view.query};`
        : [
            `CREATE TABLE ${name} (\n${fields}\n)`,
            partitionedBy(found)
              ? `PARTITION BY ${partitionedBy(found)}`
              : undefined,
            found.clustering
              ? `CLUSTER BY ${found.clustering.fields.join(", ")}`
              : undefined,
          ]
            .filter(Boolean)
            .join("\n")
            .concat(";"),
    };
    return [statement];
  },
});

export const workbenchSchema = defineResource({
  id: "workbench-schema",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<WorkbenchSchema> => {
    const datasets = (await ctx.client.datasets()).slice(0, 10);
    const listed = (
      await Promise.all(datasets.map((id) => ctx.client.tables(id)))
    ).flatMap((tables) => tables.slice(0, 20));
    const relations = await Promise.all(
      listed.map(async ({ tableReference: ref }) => {
        const found = await ctx.client.table(ref.datasetId, ref.tableId);
        return {
          schema: ref.datasetId,
          name: ref.tableId,
          kind: found.view ? ("view" as const) : ("table" as const),
          qualified: `\`${ref.projectId}.${ref.datasetId}.${ref.tableId}\``,
          columns: flatten(found.schema?.fields ?? []),
          definition: found.view?.query,
        };
      }),
    );
    return { database: ctx.config.projectId, relations };
  },
  refresh: poll("60s"),
});
