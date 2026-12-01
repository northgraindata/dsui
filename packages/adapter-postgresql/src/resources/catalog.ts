import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import { bytes, compactCount } from "../format.js";
import type { PgCatalogObject } from "../queries.js";

const KIND_ICONS: Record<PgCatalogObject["kind"], string> = {
  table: "table",
  partitioned: "layers",
  view: "eye",
  matview: "bolt",
  foreign: "plug",
  sequence: "history",
  function: "code",
};

const KIND_LABELS: Record<PgCatalogObject["kind"], string> = {
  table: "Table",
  partitioned: "Partitioned table",
  view: "View",
  matview: "Materialized view",
  foreign: "Foreign table",
  sequence: "Sequence",
  function: "Function",
};

const catalogInput = pageInput.extend({
  kind: z
    .enum([
      "",
      "table",
      "partitioned",
      "view",
      "matview",
      "foreign",
      "sequence",
      "function",
    ])
    .default(""),
  schema: z.string().default(""),
  sort: z.enum(["rows", "size", "dead", "name"]).default("rows"),
});

function deadShareOf(item: PgCatalogObject): number {
  if (item.deadRows === null || item.liveRows === null) return -1;
  return item.deadRows / Math.max(1, item.deadRows + item.liveRows);
}

function problemSummaryOf(item: PgCatalogObject): string {
  const parts: string[] = [];
  if (item.invalidIndexes > 0) parts.push("Invalid index");
  const share = deadShareOf(item);
  if (share > 0.2 && (item.deadRows ?? 0) > 10_000) parts.push("Needs vacuum");
  return parts.join(", ");
}

export const catalogPageItems = defineResource({
  id: "catalog-page-items",
  input: catalogInput,
  query: async (
    { limit, offset, search, kind, schema, sort },
    ctx: PostgreSQLContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.q.listCatalogObjects();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((item) => {
      if (kind && item.kind !== kind) return false;
      if (schema && item.schema !== schema) return false;
      if (
        needle &&
        !`${item.name} ${item.schema} ${item.database}`
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "size")
        return (b.size ?? -1) - (a.size ?? -1) || a.name.localeCompare(b.name);
      if (sort === "dead")
        return deadShareOf(b) - deadShareOf(a) || a.name.localeCompare(b.name);
      return (b.rows ?? -1) - (a.rows ?? -1) || a.name.localeCompare(b.name);
    });

    return {
      items: filtered.slice(offset, offset + limit).map((item) => {
        const problem = problemSummaryOf(item);
        const share = deadShareOf(item);
        return {
          ...item,
          kindIcon: KIND_ICONS[item.kind],
          kindLabel: KIND_LABELS[item.kind],
          subtitle: problem ? `${item.schema} · ${problem}` : item.schema,
          hasProblem: problem.length > 0,
          rowEstimate:
            item.rows === null ? "—" : `≈ ${compactCount(item.rows)}`,
          sizeLabel: item.size === null ? "—" : bytes(item.size),
          indexLabel: item.indexCount > 0 ? String(item.indexCount) : "—",
          deadLabel: share >= 0 ? `${(share * 100).toFixed(1)}%` : "—",
        };
      }),
      total: filtered.length,
      choices: {
        schema: [...new Set(all.map((item) => item.schema))].sort(),
      },
      supports: ["kind", "schema", "sort"],
    };
  },
});

const objectKeyInput = z.object({
  database: z.string(),
  schema: z.string(),
  kind: z.enum([
    "table",
    "partitioned",
    "view",
    "matview",
    "foreign",
    "sequence",
    "function",
  ]),
  name: z.string(),
});

export const catalogObject = defineResource({
  id: "catalog-object",
  input: objectKeyInput,
  query: async ({ schema, kind, name }, ctx: PostgreSQLContext) => {
    const [definition, sequenceTiles] = await Promise.all([
      ctx.client.q.getObjectDefinition(schema, kind, name),
      kind === "sequence"
        ? ctx.client.q.getSequenceDetails(schema, name)
        : Promise.resolve([]),
    ]);
    return {
      schema,
      kind,
      name,
      definition,
      sequenceTiles,
    };
  },
});

const relationKeyInput = z.object({
  schema: z.string(),
  name: z.string(),
});

export const objectColumns = defineResource({
  id: "object-columns",
  input: relationKeyInput,
  query: async ({ schema, name }, ctx: PostgreSQLContext) => {
    const cols = await ctx.client.q.getObjectColumns(schema, name);
    return cols.map((col) => ({
      name: col.name,
      type: col.type,
      badges: [
        ...(col.primary ? ["Primary key"] : []),
        ...(!col.primary && !col.nullable ? ["Not null"] : []),
      ],
      examples: col.examples.join(" · "),
      compression:
        col.avgWidth !== null
          ? `${col.avgWidth} B · ${col.storage}`
          : col.storage,
    }));
  },
});

export const objectIndexes = defineResource({
  id: "object-indexes",
  input: relationKeyInput,
  query: async ({ schema, name }, ctx: PostgreSQLContext) => {
    const rows = await ctx.client.q.getObjectIndexes(schema, name);
    return rows.map((row) => ({
      ...row,
      schema,
      tags: row.primary ? ["Primary key"] : [],
      stateLabel: row.valid ? "Valid" : "Invalid",
      stateTone: row.valid ? "healthy" : "unavailable",
      sizeLabel: row.size > 0 ? bytes(row.size) : "—",
      scansLabel: row.scans > 0 ? compactCount(row.scans) : "None",
    }));
  },
});

export const objectConstraints = defineResource({
  id: "object-constraints",
  input: relationKeyInput,
  query: ({ schema, name }, ctx: PostgreSQLContext) =>
    ctx.client.q.getObjectConstraints(schema, name),
});

export const objectPreview = defineResource({
  id: "object-preview",
  input: relationKeyInput,
  query: async ({ schema, name }, ctx: PostgreSQLContext) => {
    const res = await ctx.client.previewRelation(schema, name, 100);
    return res.rows;
  },
});

export const objectPreviewColumns = defineResource({
  id: "object-preview-columns",
  input: relationKeyInput,
  query: async ({ schema, name }, ctx: PostgreSQLContext) => {
    const cols = await ctx.client.q.getObjectColumns(schema, name);
    return cols.map((c) => ({ name: c.name, type: c.type }));
  },
});

export const workbenchSchema = defineResource({
  id: "workbench-schema",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const objects = await ctx.client.q.listCatalogObjects();
    const rels = objects.filter(
      (o) => o.kind !== "sequence" && o.kind !== "function",
    );
    const relations = await Promise.all(
      rels.slice(0, 60).map(async (rel) => {
        const cols = await ctx.client.q.getObjectColumns(rel.schema, rel.name);
        return {
          schema: rel.schema,
          name: rel.name,
          kind:
            rel.kind === "view" || rel.kind === "matview" ? "view" : "table",
          qualified: `"${rel.schema.replaceAll('"', '""')}"."${rel.name.replaceAll('"', '""')}"`,
          columns: cols.map((c) => ({
            name: c.name,
            type: c.type,
            nullable: c.nullable,
          })),
        };
      }),
    );
    return { relations };
  },
});

export const analyzeAvailable = defineResource({
  id: "analyze-available",
  query: () => ({ available: true }),
});
