import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "./context.js";
import { queriesPage } from "./resources.js";
import { bytes, records } from "./values.js";

export const runQuery = defineAction({
  id: "run-query",
  input: z.object({
    sql: z.string().trim().max(1_000_000).default(""),
    maxRows: z.number().int().positive().max(10_000).default(1_000),
  }),
  run: async (
    { sql, maxRows },
    ctx: BigQueryContext & ActionRuntimeContext,
  ) => {
    if (!sql) throw new Error("Enter a SQL query to run.");
    if (ctx.config.readOnly) {
      // BigQuery classifies the statement itself, so nothing is parsed here.
      const plan = await ctx.client.dryRun(sql, ctx.signal);
      if (plan.statistics?.query?.statementType !== "SELECT")
        throw new Error(
          "This connection is read-only; only SELECT statements can run.",
        );
    }
    let response = await ctx.client.query(sql, maxRows, ctx.signal);
    const jobId = response.jobReference?.jobId;
    while (!response.jobComplete && jobId) {
      ctx.signal?.throwIfAborted();
      response = await ctx.client.results(jobId, maxRows, ctx.signal);
    }
    ctx.invalidate(queriesPage);
    const fields = response.schema?.fields ?? [];
    const rows = records(fields, response.rows ?? []);
    return {
      columns: fields.map((field) => field.name),
      rows,
      rowCount: Number(
        response.numDmlAffectedRows ?? response.totalRows ?? rows.length,
      ),
    };
  },
});

export const estimateQuery = defineAction({
  id: "estimate-query",
  input: z.object({ sql: z.string().trim().max(1_000_000) }),
  run: async ({ sql }, ctx: BigQueryContext & ActionRuntimeContext) => {
    const plan = await ctx.client
      .dryRun(sql, ctx.signal)
      .catch((error: Error) => error);
    if (plan instanceof Error) return { text: plan.message, ok: false };
    const read = Number(plan.statistics?.totalBytesProcessed ?? 0);
    const over = read > ctx.config.maximumBytesBilled;
    return {
      text: over
        ? `Will read ${bytes(read)}, over the ${bytes(ctx.config.maximumBytesBilled)} limit`
        : `Will read ${bytes(read)}`,
      ok: !over,
    };
  },
});

export const summarizeColumns = defineAction({
  id: "summarize-columns",
  input: z.object({ dataset: z.string(), table: z.string() }),
  run: async (
    { dataset, table },
    ctx: BigQueryContext & ActionRuntimeContext,
  ) => {
    const found = await ctx.client.table(dataset, table);
    // Nested and repeated fields have no single value to compare.
    const plain = (found.schema?.fields ?? []).filter(
      (field) =>
        !field.fields &&
        field.mode !== "REPEATED" &&
        !["GEOGRAPHY", "JSON"].includes(field.type),
    );
    const select = plain
      .map(
        ({ name }, at) =>
          `CAST(MIN(\`${name}\`) AS STRING) AS min_${at}, CAST(MAX(\`${name}\`) AS STRING) AS max_${at}, APPROX_COUNT_DISTINCT(\`${name}\`) AS unique_${at}, ROUND(100 * COUNTIF(\`${name}\` IS NULL) / COUNT(*), 1) AS null_${at}`,
      )
      .join(", ");
    let response = await ctx.client.query(
      `SELECT ${select} FROM \`${ctx.config.projectId}.${dataset}.${table}\``,
      1,
      ctx.signal,
    );
    while (!response.jobComplete && response.jobReference)
      response = await ctx.client.results(response.jobReference.jobId, 1);
    const [row] = records(response.schema?.fields ?? [], response.rows ?? []);
    const rows = plain.map(({ name }, at) => ({
      column_name: name,
      min: row?.[`min_${at}`],
      max: row?.[`max_${at}`],
      approx_unique: row?.[`unique_${at}`],
      null_percentage: row?.[`null_${at}`],
    }));
    return {
      columns: [
        "column_name",
        "min",
        "max",
        "approx_unique",
        "null_percentage",
      ],
      rows,
      rowCount: rows.length,
    };
  },
});

export const cancelQuery = defineAction({
  id: "cancel-query",
  input: z.object({ jobId: z.string().min(1) }),
  run: async ({ jobId }, ctx: BigQueryContext & ActionRuntimeContext) => {
    if (ctx.config.readOnly)
      throw new Error(
        "This connection is read-only; queries cannot be canceled.",
      );
    await ctx.client.cancel(jobId);
    ctx.invalidate(queriesPage);
    return { jobId };
  },
});
