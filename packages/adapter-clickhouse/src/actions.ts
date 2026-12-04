import {
  type ActionRuntimeContext,
  defineAction,
  defineSignal,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { qualified } from "./client.js";
import type { ClickHouseContext } from "./context.js";
import { catalogResources, tableInput } from "./resources.js";
import { quoteIdentifier, validateSql } from "./sql.js";

type Context = ClickHouseContext & ActionRuntimeContext;
const eventSchema = z.object({
  operation: z.string(),
  database: z.string(),
  durationMs: z.number(),
  rowCount: z.number().optional(),
});
export const querySucceeded = defineSignal({
  id: "query-succeeded",
  type: "success",
  schema: eventSchema,
});
export const queryFailed = defineSignal({
  id: "query-failed",
  type: "error",
  schema: eventSchema,
});
export const runQuery = defineAction({
  id: "run-query",
  input: z.object({
    sql: z.string().trim().min(1).max(100_000),
    database: z.string().min(1).optional(),
    maxRows: z.number().int().min(1).max(10_000).default(1000),
  }),
  run: async (input, ctx: Context) => {
    const operation = validateSql(input.sql);
    const started = Date.now();
    const database = input.database ?? ctx.config.database;
    try {
      const result = await ctx.client.execute(input.sql, {
        ...input,
        signal: ctx.signal,
      });
      ctx.emit(querySucceeded, {
        operation,
        database,
        durationMs: Date.now() - started,
        rowCount: result.rowCount,
      });
      for (const resource of catalogResources) ctx.invalidate(resource);
      return { ...result, elapsedMs: Date.now() - started };
    } catch (error) {
      ctx.emit(queryFailed, {
        operation,
        database,
        durationMs: Date.now() - started,
      });
      throw error;
    }
  },
});
export const cancelQuery = defineAction({
  id: "cancel-query",
  input: z.object({ queryId: z.string().min(1).max(256) }),
  run: async ({ queryId }, ctx: Context) => {
    const rows = await ctx.client.cancel(queryId);
    for (const resource of catalogResources) ctx.invalidate(resource);
    return {
      status: rows.length ? "server-reported" : "no-matching-query",
      rows,
    };
  },
});
export const createDatabaseInput = z.object({
  name: z.string().min(1).max(256),
});
export const createDatabase = defineAction({
  id: "create-database",
  input: createDatabaseInput,
  run: async ({ name }, ctx: Context) => {
    await ctx.client.execute(`CREATE DATABASE ${quoteIdentifier(name)}`, {
      signal: ctx.signal,
    });
    for (const resource of catalogResources) ctx.invalidate(resource);
    return { database: name };
  },
});
export const tableCommandInput = tableInput.extend({
  operation: z.enum(["truncate", "drop", "optimize", "reload-dictionary"]),
  confirmTarget: z.string(),
});
export const tableCommand = defineAction({
  id: "table-command",
  input: tableCommandInput,
  run: async (input, ctx: Context) => {
    if (input.confirmTarget !== `${input.database}.${input.table}`)
      throw new Error(
        "Type the full database.table name to confirm the operation.",
      );
    if (ctx.config.readOnly)
      throw new Error("This connection is configured read-only.");
    const target = qualified(input.database, input.table);
    const queries = {
      truncate: `TRUNCATE TABLE ${target}`,
      drop: `DROP TABLE ${target}`,
      optimize: `OPTIMIZE TABLE ${target}`,
      "reload-dictionary": `SYSTEM RELOAD DICTIONARY ${target}`,
    };
    await ctx.client.execute(queries[input.operation], {
      database: input.database,
      signal: ctx.signal,
    });
    for (const resource of catalogResources) ctx.invalidate(resource);
    return { status: "completed", operation: input.operation };
  },
});

export const explainQuery = defineAction({
  id: "explain-query",
  input: z.object({
    sql: z.string().trim().min(1).max(100_000),
    database: z.string().min(1).optional(),
  }),
  run: async ({ sql, database }, ctx: Context) => {
    const statement = sql.trim().replace(/;\s*$/, "");
    return ctx.client.execute(`EXPLAIN ${statement}`, {
      database,
      signal: ctx.signal,
    });
  },
});

export const analyzeQuery = defineAction({
  id: "analyze-query",
  input: z.object({
    sql: z.string().trim().min(1).max(100_000),
    database: z.string().min(1).optional(),
  }),
  run: async ({ sql, database }, ctx: Context) => {
    const statement = sql.trim().replace(/;\s*$/, "");
    validateSql(statement);
    return ctx.client.execute(`EXPLAIN PIPELINE ${statement}`, {
      database,
      signal: ctx.signal,
    });
  },
});

export const summarizeTable = defineAction({
  id: "summarize-table",
  safe: true,
  input: tableInput,
  run: async ({ database, table }, ctx: Context) => {
    const cols = await ctx.client.execute(
      `SELECT name FROM system.columns WHERE database = '${database.replaceAll("'", "\\'")}' AND table = '${table.replaceAll("'", "\\'")}' ORDER BY position`,
      { signal: ctx.signal },
    );
    const target = qualified(database, table);
    const rows = await Promise.all(
      cols.rows.slice(0, 30).map(async (col) => {
        const name = String(col.name ?? "");
        const qCol = quoteIdentifier(name);
        const res = await ctx.client
          .execute(
            `SELECT toString(min(${qCol})) AS min_v, toString(max(${qCol})) AS max_v, toString(uniq(${qCol})) AS uniq_v, toString(countIf(isNull(${qCol}))) AS null_v, toString(count()) AS total_v FROM ${target}`,
            { database, signal: ctx.signal },
          )
          .catch(() => null);
        const r = res?.rows[0];
        const total = Number(r?.total_v ?? 0);
        const nulls = Number(r?.null_v ?? 0);
        return {
          column_name: name,
          min: String(r?.min_v ?? "—"),
          max: String(r?.max_v ?? "—"),
          approx_unique: String(r?.uniq_v ?? "0"),
          null_percentage: total > 0 ? ((nulls / total) * 100).toFixed(2) : "0",
        };
      }),
    );
    return {
      columns: [
        "column_name",
        "min",
        "max",
        "approx_unique",
        "null_percentage",
      ],
      rows,
    };
  },
});

export const killMutation = defineAction({
  id: "kill-mutation",
  input: z.object({ id: z.string().min(1) }),
  run: async ({ id }, ctx: Context) => {
    if (ctx.config.readOnly)
      throw new Error("This connection is configured read-only.");
    await ctx.client.execute(
      `KILL MUTATION WHERE mutation_id = '${id.replaceAll("'", "\\'")}'`,
      { signal: ctx.signal },
    );
    return { id };
  },
});

export const actions = [
  runQuery,
  explainQuery,
  analyzeQuery,
  cancelQuery,
  createDatabase,
  tableCommand,
  summarizeTable,
  killMutation,
];
