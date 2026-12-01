import { Buffer } from "node:buffer";
import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";
import {
  databaseSize,
  databases,
  overview,
  relations,
  schemas,
  tables,
  views,
} from "../resources/catalog.js";
import { catalogItem, catalogPageItems } from "../resources/catalog-page.js";
import { quackLogPrompt, queryHistory } from "../resources/history.js";
import { workbenchSchema } from "../resources/workbench.js";
import { queryFailed, querySucceeded } from "../signals.js";
import { queryHistoryStore } from "../stores/index.js";

type Ctx = DuckDbContext & ActionRuntimeContext;

export const runQueryInput = z.object({ sql: z.string().min(1) });

export const runQuery = defineAction({
  id: "run-query",
  input: runQueryInput,
  run: async ({ sql }, ctx: Ctx) => {
    const started = Date.now();
    try {
      const result = await ctx.client.execute(sql, { signal: ctx.signal });
      const durationMs = Date.now() - started;
      ctx.stores.get(queryHistoryStore).actions.append({
        id: crypto.randomUUID(),
        sql,
        status: "SUCCESS",
        rows: result.rows.length,
        elapsedMs: Date.now() - started,
        startedAt: new Date(started).toISOString(),
      });
      ctx.invalidate(queryHistory);
      ctx.emit(querySucceeded, {
        operation: sqlOperation(sql),
        durationMs,
        rowCount: result.rows.length,
      });
      // The worksheet accepts arbitrary SQL, so a successful statement may have
      // changed any part of the catalog. Invalidating is intentionally broad here;
      // resources still reload lazily as their explorer branches become visible.
      ctx.invalidate(databases);
      ctx.invalidate(schemas);
      ctx.invalidate(relations);
      ctx.invalidate(tables);
      ctx.invalidate(views);
      ctx.invalidate(catalogPageItems);
      ctx.invalidate(catalogItem);
      ctx.invalidate(workbenchSchema);
      ctx.invalidate(databaseSize);
      ctx.invalidate(overview);
      return { ...result, elapsedMs: durationMs };
    } catch (error) {
      ctx.stores.get(queryHistoryStore).actions.append({
        id: crypto.randomUUID(),
        sql,
        status: "ERROR",
        rows: 0,
        elapsedMs: Date.now() - started,
        startedAt: new Date(started).toISOString(),
        message: error instanceof Error ? error.message : "Query failed",
      });
      await ctx.stores.get(queryHistoryStore).flush();
      ctx.emit(queryFailed, {
        operation: sqlOperation(sql),
        durationMs: Date.now() - started,
        ...(errorCode(error) ? { errorCode: errorCode(error) } : {}),
      });
      throw error;
    }
  },
});

export const explainQuery = defineAction({
  id: "explain-query",
  input: runQueryInput,
  run: async ({ sql }, ctx: Ctx) =>
    ctx.client.execute(`EXPLAIN ${sql}`, { signal: ctx.signal }),
});

export const analyzeQuery = defineAction({
  id: "analyze-query",
  input: runQueryInput,
  run: async ({ sql }, ctx: Ctx) => {
    if (ctx.config.method !== "quack")
      throw new Error("Explain analyze is available for Quack connections.");
    const statement = sql.trim().replace(/;\s*$/, "");
    if (
      !/^\s*(select|with|from)\b/i.test(statement) ||
      /\b(insert|update|delete|create|drop|alter|copy|attach|detach)\b/i.test(
        statement,
      ) ||
      statement.includes(";")
    )
      throw new Error("Explain analyze accepts one query.");
    return ctx.client.execute(`EXPLAIN ANALYZE ${statement}`, {
      signal: ctx.signal,
    });
  },
});

export const enableQuackLog = defineAction({
  id: "enable-quack-log",
  run: async (_input: undefined, ctx: Ctx) => {
    if (ctx.config.method !== "quack")
      throw new Error("Quack logging requires a server connection.");
    await ctx.client.execute("CALL enable_logging('Quack')", {
      signal: ctx.signal,
    });
    ctx.invalidate(quackLogPrompt);
    ctx.invalidate(queryHistory);
    return { enabled: true };
  },
});

export const exportQueryInput = z.object({
  sql: z.string().min(1),
  format: z.enum(["CSV", "JSON"]),
});

export const exportQuery = defineAction({
  id: "export-query",
  input: exportQueryInput,
  run: async ({ sql, format }, ctx: Ctx) => {
    const result = await ctx.client.execute(sql, { signal: ctx.signal });
    const data =
      format === "JSON"
        ? JSON.stringify(result.rows, null, 2)
        : [
            result.columns.map(csvCell).join(","),
            ...result.rows.map((row) =>
              result.columns.map((column) => csvCell(row[column])).join(","),
            ),
          ].join("\r\n");
    return {
      filename: `duckdb-query.${format.toLocaleLowerCase()}`,
      base64: Buffer.from(data, "utf8").toString("base64"),
    };
  },
});

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function sqlOperation(sql: string): string {
  return (
    /^(?:select|insert|update|delete|merge|create|alter|drop|truncate|with|begin|commit|rollback|explain|call|attach|detach|copy|install|load)\b/i
      .exec(sql.trim())?.[0]
      .toUpperCase() ?? "OTHER"
  );
}

function errorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("code" in error))
    return undefined;
  return typeof error.code === "string" ? error.code : undefined;
}

export const cancelQuery = defineAction({
  id: "cancel-query",
  run: (_input, ctx: Ctx) => {
    ctx.client.interrupt();
    return { status: "CANCELLED" };
  },
});
