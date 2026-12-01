import {
  defineResource,
  poll,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";
import { queryHistoryStore } from "../stores/index.js";

export const version = defineResource({
  id: "version",
  query: async (_input: undefined, ctx: DuckDbContext) => ({
    version: await ctx.client.version(),
  }),
});

export const databases = defineResource({
  id: "databases",
  query: async (_input: undefined, ctx: DuckDbContext) =>
    (await ctx.client.listDatabases()).filter(
      (database) => database.name !== "system" && database.name !== "temp",
    ),
  refresh: poll("30s"),
});

export const databaseSize = defineResource({
  id: "database-size",
  input: z.object({ database: z.string().optional() }),
  query: async ({ database }, ctx: DuckDbContext) =>
    (await ctx.client.databaseSize(database)).rows[0] ?? {},
});

export const databaseStorage = defineResource({
  id: "database-storage",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const current = await ctx.client.execute(
      "SELECT current_database() AS name",
    );
    const currentName = String(current.rows[0]?.name ?? "");
    const databases = (await ctx.client.listDatabases()).filter(
      (database) => database.name !== "system" && database.name !== "temp",
    );
    return Promise.all(
      databases.map(async (database) => {
        const summary = await ctx.client.storageSummary(database.name);
        return {
          name: database.name,
          path: database.path ?? "In memory",
          size: summary.size,
          free: summary.free,
          wal: summary.wal,
          walBytes: summary.walBytes,
          readOnly: database.readonly,
          tags: database.readonly ? ["Read-only"] : [],
          canDetach: database.name !== currentName,
          canCheckpoint: !database.readonly && Boolean(database.path),
          access: database.readonly ? "Read only" : "Read and write",
          accessTone: database.readonly ? "info" : "healthy",
          storagePath: summary.path,
        };
      }),
    );
  },
  refresh: poll("30s"),
});

export const overview = defineResource({
  id: "overview",
  query: (_input: undefined, ctx: DuckDbContext) => ctx.client.getOverview(),
});

export const databaseStats = defineResource({
  id: "database-stats",
  query: (_input: undefined, ctx: DuckDbContext) => ctx.client.databaseStats(),
  refresh: poll("30s"),
});

export const tableRowCounts = defineResource({
  id: "table-row-counts",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  query: async ({ database, schema, table }, ctx: DuckDbContext) => ({
    database,
    schema,
    name: table,
    rows: await ctx.client.countRows(database, schema, table),
  }),
});

export const storageMeter = defineResource({
  id: "storage-meter",
  input: z.object({ database: z.string().optional() }),
  query: async ({ database }, ctx: DuckDbContext) => {
    const [summary, tableBytes] = await Promise.all([
      ctx.client.storageSummary(database),
      ctx.client.tableDataBytes(database),
    ]);
    const table = Math.min(tableBytes, summary.sizeBytes);
    return {
      segments: [
        { label: "Table data", value: table, tone: "info" },
        {
          label: "Indexes, metadata & free pages",
          value: Math.max(0, summary.sizeBytes - table),
          tone: "muted",
        },
      ],
    };
  },
});

export const recentTables = defineResource({
  id: "recent-tables",
  input: z.object({ limit: z.number().int().min(1).max(25).default(5) }),
  query: async ({ limit }, ctx: DuckDbContext) => {
    const databases = (await ctx.client.listDatabases()).filter(
      (database) => database.name !== "system" && database.name !== "temp",
    );
    const perDatabase = await Promise.all(
      databases.map(async (database) => {
        const schemas = await ctx.client.listSchemas(database.name);
        const perSchema = await Promise.all(
          schemas.map(async (schema) => {
            const tables = await ctx.client.listTables(
              database.name,
              schema.name,
            );
            return Promise.all(
              tables.map(async (table) => ({
                database: database.name,
                schema: schema.name,
                name: table.name,
                kind: "table",
                rows: await ctx.client.countRows(
                  database.name,
                  schema.name,
                  table.name,
                ),
              })),
            );
          }),
        );
        return perSchema.flat();
      }),
    );
    return perDatabase
      .flat()
      .sort((left, right) => right.rows - left.rows)
      .slice(0, limit);
  },
  refresh: poll("60s"),
});

function ageLabel(startedAt: string): string {
  const seconds = Math.max(
    0,
    Math.round((Date.now() - Date.parse(startedAt)) / 1000),
  );
  if (seconds < 60) return `${seconds} sec ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export const databaseCards = defineResource({
  id: "database-cards",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const [databases, stats] = await Promise.all([
      ctx.client.listDatabases(),
      ctx.client.databaseStats(),
    ]);
    const byName = new Map(stats.map((entry) => [entry.database, entry]));
    const visible = databases.filter(
      (database) => database.name !== "system" && database.name !== "temp",
    );
    const isPrimary = (database: { name: string; path: string | null }) =>
      ctx.config.method === "memory"
        ? database.name === "memory"
        : database.path != null && database.path === ctx.config.path;
    const primaryMatched = visible.some(isPrimary);
    return visible.map((database, index) => {
      const counts = byName.get(database.name);
      const primary = primaryMatched ? isPrimary(database) : index === 0;
      const remote = !database.internal && !database.path;
      return {
        name: database.name,
        icon: "database",
        title: database.name,
        description:
          database.path ?? (primary ? "Local database" : "Attached database"),
        ...(primary
          ? { badge: "Primary" }
          : remote
            ? { badge: "Attached" }
            : {}),
        meta: [
          `${counts?.schemas ?? 0} schemas`,
          `${counts?.tables ?? 0} tables`,
          `${counts?.views ?? 0} views`,
        ],
        link: { path: "/catalog", params: {} },
      };
    });
  },
  refresh: poll("30s"),
});

export const extensionCards = defineResource({
  id: "extension-cards",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const extensions = await ctx.client.listExtensions();
    return extensions
      .filter((extension) => extension.installed)
      .map((extension) => ({
        name: extension.name,
        icon: "layers",
        title: extension.name,
        description: extension.description || `Version ${extension.version}`,
        badge: extension.loaded ? "Loaded" : "Available",
        badgeTone: extension.loaded ? "healthy" : "info",
        link: {
          path: "/extensions/:extension",
          params: { extension: "name" },
        },
      }));
  },
  refresh: poll("60s"),
});

export const recentQueries = defineResource({
  id: "recent-queries",
  input: z.object({ limit: z.number().int().min(1).max(25).default(5) }),
  query: async ({ limit }, ctx: DuckDbContext & ResourceRuntimeContext) => {
    const entries = ctx.stores
      .get(queryHistoryStore)
      .get()
      .entries.filter((entry) => entry.status === "SUCCESS");
    return entries.slice(0, limit).map((entry) => ({
      query: entry.sql.length > 48 ? `${entry.sql.slice(0, 47)}…` : entry.sql,
      age: ageLabel(entry.startedAt),
      duration: `${entry.elapsedMs} ms`,
    }));
  },
  refresh: poll("10s"),
});

export const databaseDetails = defineResource({
  id: "database-details",
  input: z.object({ database: z.string() }),
  query: async ({ database }, ctx: DuckDbContext) => {
    const details = await ctx.client.getDatabase(database);
    if (!details) throw new Error(`Database not found: ${database}`);
    return {
      type: details.internal ? "DuckDB" : "Attached",
      path: details.path ?? ":memory:",
      readOnly: details.readonly,
    };
  },
});

export const schemas = defineResource({
  id: "schemas",
  input: z.object({ database: z.string() }),
  query: ({ database }, ctx: DuckDbContext) => ctx.client.listSchemas(database),
});

export const tables = defineResource({
  id: "tables",
  input: z.object({
    database: z.string().default("memory"),
    schema: z.string().default("main"),
  }),
  query: ({ database, schema }, ctx: DuckDbContext) =>
    ctx.client.listTables(database, schema),
  refresh: poll("30s"),
});

export const views = defineResource({
  id: "views",
  input: z.object({
    database: z.string().default("memory"),
    schema: z.string().default("main"),
  }),
  query: ({ database, schema }, ctx: DuckDbContext) =>
    ctx.client.listViews(database, schema),
});

export const relations = defineResource({
  id: "relations",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    search: z.string().optional(),
    type: z.enum(["all", "table", "view"]).default("all"),
  }),
  query: async ({ database, schema, search, type }, ctx: DuckDbContext) => {
    const [tableRows, viewRows] = await Promise.all([
      type === "view" ? [] : ctx.client.listTables(database, schema),
      type === "table" ? [] : ctx.client.listViews(database, schema),
    ]);
    const needle = search?.trim().toLocaleLowerCase();
    return [
      ...tableRows.map((relation) => ({
        ...relation,
        type: "TABLE",
        relationType: "tables",
        relation: relation.name,
      })),
      ...viewRows.map((relation) => ({
        ...relation,
        type: "VIEW",
        relationType: "views",
        relation: relation.name,
      })),
    ]
      .filter(
        (relation) =>
          !needle || relation.name.toLocaleLowerCase().includes(needle),
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  },
});

export const tableColumns = defineResource({
  id: "table-columns",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  query: ({ database, schema, table }, ctx: DuckDbContext) =>
    ctx.client.getColumns(database, schema, table),
});

export const tableColumnList = defineResource({
  id: "table-column-list",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
    kind: z.enum(["table", "view"]).default("table"),
  }),
  query: async ({ database, schema, table, kind }, ctx: DuckDbContext) => {
    const qualified = [database, schema, table]
      .map((name) => `"${name.replaceAll('"', '""')}"`)
      .join(".");
    const [columns, preview, storage] = await Promise.all([
      ctx.client.getColumns(database, schema, table),
      ctx.client.previewTable(database, schema, table, 3),
      kind === "table"
        ? ctx.client.execute(
            `SELECT column_name, compression FROM pragma_storage_info('${qualified.replaceAll("'", "''")}')`,
          )
        : Promise.resolve({ rows: [] }),
    ]);
    return columns.map((column) => ({
      ...column,
      badges: [
        column.primary ? "Primary key" : "",
        !column.nullable && !column.primary ? "Not null" : "",
      ].filter(Boolean),
      compression: [
        ...new Set(
          storage.rows
            .filter((row) => row.column_name === column.name)
            .map((row) => String(row.compression)),
        ),
      ].join(", "),
      examples: [
        ...new Set(
          preview.rows
            .map((row) => row[column.name])
            .filter((value) => value !== null && value !== undefined)
            .map(String),
        ),
      ]
        .slice(0, 3)
        .join(" · "),
    }));
  },
});

export const tableIndexes = defineResource({
  id: "table-indexes",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  query: async ({ database, schema, table }, ctx: DuckDbContext) => {
    const [indexes, constraints] = await Promise.all([
      ctx.client.listIndexes(database, schema),
      ctx.client.execute(
        `SELECT constraint_name, constraint_text FROM duckdb_constraints() WHERE database_name = '${database.replaceAll("'", "''")}' AND schema_name = '${schema.replaceAll("'", "''")}' AND table_name = '${table.replaceAll("'", "''")}' AND constraint_type IN ('PRIMARY KEY', 'UNIQUE')`,
      ),
    ]);
    return [
      ...indexes.filter((item) => item.table === table),
      ...constraints.rows.map((row) => ({
        name: String(row.constraint_name),
        sql: String(row.constraint_text),
      })),
    ];
  },
});

export const tablePreview = defineResource({
  id: "table-preview",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
    limit: z.number().int().min(1).max(1000).default(100),
  }),
  query: async ({ database, schema, table, limit }, ctx: DuckDbContext) =>
    (await ctx.client.previewTable(database, schema, table, limit)).rows,
});

export const tableDdl = defineResource({
  id: "table-ddl",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  query: async ({ database, schema, table }, ctx: DuckDbContext) => ({
    sql: await ctx.client.getTableDdl(database, schema, table),
  }),
});

export const viewDdl = defineResource({
  id: "view-ddl",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    view: z.string(),
  }),
  query: async ({ database, schema, view }, ctx: DuckDbContext) => ({
    sql: await ctx.client.getViewDdl(database, schema, view),
  }),
});

export const columnProfile = defineResource({
  id: "column-profile",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    table: z.string(),
  }),
  query: async ({ database, schema, table }, ctx: DuckDbContext) =>
    (await ctx.client.summarizeTable(database, schema, table)).rows,
});

export const sequences = defineResource({
  id: "sequences",
  input: z.object({
    database: z.string().default("memory"),
    schema: z.string().default("main"),
  }),
  query: ({ database, schema }, ctx: DuckDbContext) =>
    ctx.client.listSequences(database, schema),
});

export const indexes = defineResource({
  id: "indexes",
  input: z.object({
    database: z.string().default("memory"),
    schema: z.string().default("main"),
  }),
  query: ({ database, schema }, ctx: DuckDbContext) =>
    ctx.client.listIndexes(database, schema),
});

export const macros = defineResource({
  id: "macros",
  input: z.object({
    database: z.string().default("memory"),
    schema: z.string().default("main"),
  }),
  query: ({ database, schema }, ctx: DuckDbContext) =>
    ctx.client.listMacros(database, schema),
});

export const functions = defineResource({
  id: "functions",
  input: z.object({ search: z.string().optional() }),
  query: ({ search }, ctx: DuckDbContext) =>
    ctx.client.listFunctions(search ?? ""),
});

export const types = defineResource({
  id: "types",
  query: (_input: undefined, ctx: DuckDbContext) => ctx.client.listTypes(),
});
