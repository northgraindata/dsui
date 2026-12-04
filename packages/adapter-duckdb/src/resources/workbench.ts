import { defineResource } from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";

const quote = (value: string) => `"${value.replaceAll('"', '""')}"`;

export const workbenchSchema = defineResource({
  id: "workbench-schema",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const [columns, views] = await Promise.all([
      ctx.client.execute(`
        SELECT database_name, schema_name, table_name, column_name, data_type, is_nullable
        FROM duckdb_columns()
        WHERE database_name NOT IN ('system', 'temp')
        ORDER BY database_name, schema_name, table_name, column_index
      `),
      ctx.client.execute(`
        SELECT database_name, schema_name, view_name, sql
        FROM duckdb_views()
        WHERE database_name NOT IN ('system', 'temp')
      `),
    ]);
    const byRelation = new Map<string, Record<string, unknown>>();
    for (const row of columns.rows) {
      const database = String(row.database_name);
      const schema = String(row.schema_name);
      const name = String(row.table_name);
      const key = `${database}.${schema}.${name}`;
      const relation = byRelation.get(key) ?? {
        database,
        schema: `${database}.${schema}`,
        name,
        kind: "table",
        qualified: [database, schema, name].map(quote).join("."),
        columns: [],
      };
      const relationColumns = relation.columns as Record<string, unknown>[];
      relationColumns.push({
        name: String(row.column_name),
        type: String(row.data_type),
        nullable: row.is_nullable !== false,
      });
      byRelation.set(key, relation);
    }
    for (const row of views.rows) {
      const database = String(row.database_name);
      const schema = String(row.schema_name);
      const name = String(row.view_name);
      const key = `${database}.${schema}.${name}`;
      const relation = byRelation.get(key);
      if (relation) {
        relation.kind = "view";
        relation.definition = String(row.sql ?? "");
      }
    }
    return { relations: [...byRelation.values()] };
  },
});

export const analyzeAvailable = defineResource({
  id: "analyze-available",
  query: (_input: undefined, ctx: DuckDbContext) => ({
    available: ctx.config.method === "quack",
  }),
});
