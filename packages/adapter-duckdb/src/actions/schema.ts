import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";
import {
  databaseSize,
  databaseStorage,
  databases,
  indexes,
  overview,
  relations,
  schemas,
  tables,
  views,
} from "../resources/catalog.js";
import { catalogItem, catalogPageItems } from "../resources/catalog-page.js";
import { workbenchSchema } from "../resources/workbench.js";

type Ctx = DuckDbContext & ActionRuntimeContext;

const qualified = z.object({
  database: z.string().default("memory"),
  schema: z.string().default("main"),
});

export const attachInput = z.object({
  source: z.string().min(1),
  alias: z.string().min(1),
  readOnly: z.preprocess(
    (value) => (value === "true" ? true : value === "false" ? false : value),
    z.boolean().default(true),
  ),
});

export const attachDatabase = defineAction({
  id: "attach",
  input: attachInput,
  run: async ({ source, alias, readOnly }, ctx: Ctx) => {
    await ctx.client.attach({ source, alias, readOnly });
    ctx.invalidate(databases);
    ctx.invalidate(databaseStorage);
    ctx.invalidate(schemas);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { alias, attached: true };
  },
});

export const detachDatabase = defineAction({
  id: "detach",
  input: z.object({ database: z.string().min(1) }),
  run: async ({ database }, ctx: Ctx) => {
    await ctx.client.detach(database);
    ctx.invalidate(databases);
    ctx.invalidate(databaseStorage);
    ctx.invalidate(databaseSize);
    ctx.invalidate(schemas);
    ctx.invalidate(relations);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { database, detached: true };
  },
});

export const checkpointDatabase = defineAction({
  id: "checkpoint-database",
  input: z.object({ database: z.string().min(1) }),
  run: async ({ database }, ctx: Ctx) => {
    await ctx.client.execute(`CHECKPOINT ${identifierPath(database)}`);
    ctx.invalidate(databaseStorage);
    return { database, checkpointed: true };
  },
});

export const createSchema = defineAction({
  id: "create-schema",
  input: qualified,
  run: async ({ database, schema }, ctx: Ctx) => {
    await ctx.client.execute(`CREATE SCHEMA ${scoped(database, schema)}`);
    ctx.invalidate(databases);
    invalidateCatalog(ctx);
    return { schema, created: true };
  },
});

export const dropSchema = defineAction({
  id: "drop-schema",
  input: qualified,
  run: async ({ database, schema }, ctx: Ctx) => {
    await ctx.client.execute(`DROP SCHEMA ${scoped(database, schema)}`);
    ctx.invalidate(databases);
    invalidateCatalog(ctx);
    return { schema, dropped: true };
  },
});

export const createTable = defineAction({
  id: "create-table",
  input: z.object({
    schema: z.string().default("main"),
    name: z.string().min(1),
    sql: z.string().min(1),
  }),
  run: async ({ schema, name, sql }, ctx: Ctx) => {
    await ctx.client.execute(sql);
    ctx.invalidate(tables);
    ctx.invalidate(relations);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { schema, name, created: true };
  },
});

export const dropTable = defineAction({
  id: "drop-table",
  input: qualified.extend({ table: z.string().min(1) }),
  run: async ({ database, schema, table }, ctx: Ctx) => {
    await ctx.client.execute(`DROP TABLE ${full(database, schema, table)}`);
    ctx.invalidate(tables);
    ctx.invalidate(relations);
    ctx.invalidate(databaseSize);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { table, dropped: true };
  },
});

export const createView = defineAction({
  id: "create-view",
  input: z.object({
    schema: z.string().default("main"),
    name: z.string().min(1),
    sql: z.string().min(1),
  }),
  run: async ({ name, sql }, ctx: Ctx) => {
    await ctx.client.execute(sql);
    ctx.invalidate(views);
    ctx.invalidate(relations);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { name, created: true };
  },
});

export const dropView = defineAction({
  id: "drop-view",
  input: qualified.extend({ view: z.string().min(1) }),
  run: async ({ database, schema, view }, ctx: Ctx) => {
    await ctx.client.execute(`DROP VIEW ${full(database, schema, view)}`);
    ctx.invalidate(views);
    ctx.invalidate(relations);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { view, dropped: true };
  },
});

export const createIndex = defineAction({
  id: "create-index",
  input: z.object({ name: z.string().min(1), sql: z.string().min(1) }),
  run: async ({ name, sql }, ctx: Ctx) => {
    await ctx.client.execute(sql);
    ctx.invalidate(indexes);
    invalidateCatalog(ctx);
    return { name, created: true };
  },
});

export const dropIndex = defineAction({
  id: "drop-index",
  input: z.object({ index: z.string().min(1) }),
  run: async ({ index }, ctx: Ctx) => {
    await ctx.client.execute(`DROP INDEX ${identifierPath(index)}`);
    ctx.invalidate(indexes);
    invalidateCatalog(ctx);
    return { index, dropped: true };
  },
});

export const importDataInput = z.object({
  table: z.string().min(1),
  source: z.string().min(1),
  format: z.enum(["CSV", "PARQUET", "JSON", "AUTO"]).default("AUTO"),
});

export const importData = defineAction({
  id: "import-data",
  input: importDataInput,
  run: async ({ table, source, format }, ctx: Ctx) => {
    await ctx.client.execute(
      `COPY ${identifierPath(table)} FROM '${literal(source)}' (FORMAT ${format})`,
    );
    ctx.invalidate(tables);
    invalidateCatalog(ctx);
    return { table, imported: true };
  },
});

export const loadDataInput = z.object({
  source: z.string().min(1),
  table: z.string().min(1),
  format: z.enum(["CSV", "PARQUET", "JSON"]).default("CSV"),
});

export const loadData = defineAction({
  id: "load-data",
  input: loadDataInput,
  run: async ({ source, table, format }, ctx: Ctx) => {
    const reader =
      format === "PARQUET"
        ? "read_parquet"
        : format === "JSON"
          ? "read_json_auto"
          : "read_csv_auto";
    await ctx.client.execute(
      `CREATE TABLE ${identifierPath(table)} AS SELECT * FROM ${reader}('${literal(source)}')`,
    );
    ctx.invalidate(tables);
    ctx.invalidate(overview);
    invalidateCatalog(ctx);
    return { table, loaded: true };
  },
});

export const previewData = defineAction({
  id: "preview-data",
  input: z.object({
    source: z.string().min(1),
    format: z.enum(["CSV", "PARQUET", "JSON"]),
  }),
  run: async ({ source, format }, ctx: Ctx) => {
    const reader =
      format === "PARQUET"
        ? "read_parquet"
        : format === "JSON"
          ? "read_json_auto"
          : "read_csv_auto";
    return ctx.client.execute(
      `SELECT * FROM ${reader}('${literal(source)}') LIMIT 50`,
      { signal: ctx.signal },
    );
  },
});

export const summarizeTable = defineAction({
  id: "summarize-table",
  safe: true,
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  run: ({ database, schema, table }, ctx: Ctx) =>
    ctx.client.execute(
      `SUMMARIZE SELECT * FROM ${full(database, schema, table)}`,
      { signal: ctx.signal },
    ),
});

export const browseImportFiles = defineAction({
  id: "browse-import-files",
  safe: true,
  input: z.object({ directory: z.string().min(1) }),
  run: async ({ directory }, ctx: Ctx) => {
    const root = directory.replace(/\/+$/, "") || "/";
    const prefix = root === "/" ? "/" : `${root}/`;
    const [direct, nested] = await Promise.all([
      ctx.client.execute(
        `SELECT file FROM glob('${literal(prefix)}*') LIMIT 501`,
        { signal: ctx.signal },
      ),
      ctx.client.execute(
        `SELECT file FROM glob('${literal(prefix)}*/*') LIMIT 501`,
        { signal: ctx.signal },
      ),
    ]);
    const files = direct.rows.map((row) => String(row.file));
    const directories = [
      ...new Set(
        nested.rows
          .map((row) => String(row.file).slice(prefix.length).split("/")[0])
          .filter(Boolean),
      ),
    ].map((name) => `${prefix}${name}`);
    return {
      directory: root,
      directories: directories.sort(),
      files: files.sort(),
      truncated: files.length > 500 || nested.rows.length > 500,
    };
  },
});

function quote(identifier: string): string {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function invalidateCatalog(ctx: Ctx): void {
  ctx.invalidate(catalogPageItems);
  ctx.invalidate(catalogItem);
  ctx.invalidate(workbenchSchema);
}

function identifierPath(value: string): string {
  return value.split(".").map(quote).join(".");
}

function scoped(database: string, schema: string): string {
  return `${quote(database)}.${quote(schema)}`;
}

function full(database: string, schema: string, name: string): string {
  return `${scoped(database, schema)}.${quote(name)}`;
}

function literal(value: string): string {
  return value.replace(/'/g, "''");
}
