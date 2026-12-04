import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { ClickHouseContext } from "../context.js";
import { bytes, compactCount, ratioLabel } from "../format.js";
import { createClickHouseQueries } from "../queries.js";

const KIND_ICONS: Record<string, string> = {
  table: "table",
  view: "eye",
  "materialized-view": "bolt",
  dictionary: "code",
};

const KIND_LABELS: Record<string, string> = {
  table: "Table",
  view: "View",
  "materialized-view": "Materialized view",
  dictionary: "Dictionary",
};

const catalogInput = pageInput.extend({
  kind: z
    .enum(["", "table", "view", "materialized-view", "dictionary"])
    .default(""),
  database: z.string().default(""),
  engine: z.string().default(""),
  sort: z.enum(["size", "rows", "parts", "name"]).default("size"),
});

export const catalogPageItems = defineResource({
  id: "catalog-page-items",
  input: catalogInput,
  query: async (
    { limit, offset, search, kind, database, engine, sort },
    ctx: ClickHouseContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listCatalogTables();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((item) => {
      if (kind && item.kind !== kind) return false;
      if (database && item.database !== database) return false;
      if (engine && item.engine !== engine) return false;
      if (
        needle &&
        !`${item.key} ${item.comment}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === "name") return a.key.localeCompare(b.key);
      if (sort === "rows") return (b.rows ?? -1) - (a.rows ?? -1);
      if (sort === "parts") return (b.parts ?? -1) - (a.parts ?? -1);
      return b.compressed - a.compressed;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        ...item,
        kindIcon: KIND_ICONS[item.kind] ?? "table",
        kindLabel: KIND_LABELS[item.kind] ?? "Table",
        subtitle: `${item.database} · ${item.engine}`,
        rowEstimate: item.rows === null ? "—" : `≈ ${compactCount(item.rows)}`,
        sizeLabel: item.compressed > 0 ? bytes(item.compressed) : "—",
        ratioLabel: ratioLabel(item.uncompressed, item.compressed),
        partsLabel:
          item.parts === null ? "—" : item.parts.toLocaleString("en-US"),
      })),
      total: filtered.length,
      choices: {
        database: [...new Set(all.map((t) => t.database))].sort(),
        engine: [...new Set(all.map((t) => t.engine))].sort(),
      },
      supports: ["kind", "database", "engine", "sort"],
    };
  },
});

const tableKeyInput = z.object({
  database: z.string(),
  table: z.string(),
});

export const tableDetail = defineResource({
  id: "table-detail",
  input: tableKeyInput,
  query: async ({ database, table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listCatalogTables();
    const found = all.find((t) => t.database === database && t.name === table);
    if (!found) throw new Error(`Table not found: ${database}.${table}`);
    return {
      ...found,
      tiles: [
        {
          label: "Rows",
          value: found.rows === null ? "—" : `≈ ${compactCount(found.rows)}`,
        },
        { label: "On disk", value: bytes(found.compressed) },
        {
          label: "Compression",
          value: ratioLabel(found.uncompressed, found.compressed),
        },
        {
          label: "Active parts",
          value:
            found.parts === null ? "—" : found.parts.toLocaleString("en-US"),
        },
      ],
    };
  },
});

export const chTableColumns = defineResource({
  id: "ch-table-columns",
  input: tableKeyInput,
  query: async ({ database, table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const cols = await q.getTableColumns(database, table);
    return cols.map((c) => ({
      name: c.name,
      type: c.type,
      badges: [
        ...(c.isSorting ? ["Sorting key"] : []),
        ...(c.isPartition ? ["Partition"] : []),
      ],
      examples: c.codec ? `CODEC(${c.codec})` : "",
      compression:
        c.compressed > 0
          ? `${bytes(c.compressed)} (${ratioLabel(c.uncompressed, c.compressed)})`
          : "—",
    }));
  },
});

export const chTablePartitions = defineResource({
  id: "ch-table-partitions",
  input: tableKeyInput,
  query: async ({ database, table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const parts = await q.getTablePartitions(database, table);
    return parts.map((p) => ({
      ...p,
      rowsLabel: compactCount(p.rows),
      sizeLabel: bytes(p.compressed),
      ratioLabel: ratioLabel(p.uncompressed, p.compressed),
    }));
  },
});

export const chTablePreview = defineResource({
  id: "ch-table-preview",
  input: tableKeyInput,
  query: async ({ database, table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const res = await q.previewTable(database, table, 100);
    return res.rows;
  },
});

export const chTablePreviewColumns = defineResource({
  id: "ch-table-preview-columns",
  input: tableKeyInput,
  query: async ({ database, table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const cols = await q.getTableColumns(database, table);
    return cols.map((c) => ({ name: c.name, type: c.type }));
  },
});

export const workbenchSchema = defineResource({
  id: "workbench-schema",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const tables = await q.listCatalogTables();
    const relations = await Promise.all(
      tables.slice(0, 60).map(async (t) => {
        const cols = await q.getTableColumns(t.database, t.name);
        return {
          schema: t.database,
          name: t.name,
          kind:
            t.kind === "view" || t.kind === "materialized-view"
              ? "view"
              : "table",
          qualified: `\`${t.database.replaceAll("`", "``")}\`.\`${t.name.replaceAll("`", "``")}\``,
          columns: cols.map((c) => ({
            name: c.name,
            type: c.type,
            nullable: c.type.startsWith("Nullable("),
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
