import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import {
  catalogObject,
  catalogPageItems,
  objectColumns,
  objectIndexes,
} from "../resources/catalog.js";
import { overviewIssues } from "../resources/overview.js";

const tableInput = z.object({
  schema: z.string().min(1),
  name: z.string().min(1),
});

export const vacuumTable = defineAction({
  id: "vacuum-table",
  input: tableInput,
  run: async (
    { schema, name },
    ctx: PostgreSQLContext & ActionRuntimeContext,
  ) => {
    await ctx.client.q.vacuumTable(schema, name);
    ctx.invalidate(catalogPageItems);
    ctx.invalidate(catalogObject);
    ctx.invalidate(objectColumns);
    ctx.invalidate(overviewIssues);
    return { schema, name };
  },
});

export const analyzeTable = defineAction({
  id: "analyze-table",
  safe: true,
  input: tableInput,
  run: async (
    { schema, name },
    ctx: PostgreSQLContext & ActionRuntimeContext,
  ) => {
    await ctx.client.q.analyzeTable(schema, name);
    ctx.invalidate(catalogPageItems);
    ctx.invalidate(catalogObject);
    ctx.invalidate(objectColumns);
    return { schema, name };
  },
});

export const reindexIndex = defineAction({
  id: "reindex-index",
  input: tableInput,
  run: async (
    { schema, name },
    ctx: PostgreSQLContext & ActionRuntimeContext,
  ) => {
    await ctx.client.q.reindexIndex(schema, name);
    ctx.invalidate(objectIndexes);
    ctx.invalidate(catalogPageItems);
    ctx.invalidate(overviewIssues);
    return { schema, name };
  },
});

export const summarizeTable = defineAction({
  id: "summarize-table",
  safe: true,
  input: z.object({
    schema: z.string().min(1),
    table: z.string().min(1),
  }),
  run: ({ schema, table }, ctx: PostgreSQLContext) =>
    ctx.client.q.summarizeTable(schema, table),
});
