import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { CatalogItem, DuckDbContext } from "../context.js";

const input = pageInput.extend({
  kind: z.enum(["", "table", "view", "macro", "sequence"]).default(""),
  database: z.string().default(""),
  schema: z.string().default(""),
  sort: z.enum(["name", "rows", "columns"]).default("rows"),
});

const kindIcons: Record<CatalogItem["kind"], string> = {
  table: "table",
  view: "eye",
  macro: "bolt",
  sequence: "history",
};

function compactCount(value: number): string {
  if (value < 10_000) return value.toLocaleString("en-US");
  const [size, unit] = (
    [
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
    ] as const
  ).find(([size]) => value >= size) ?? [1, ""];
  const amount = value / size;
  return `${amount < 100 ? amount.toFixed(1) : Math.round(amount)} ${unit}`;
}

const compare = (left: CatalogItem, right: CatalogItem, sort: string) => {
  if (sort === "name") return left.name.localeCompare(right.name);
  const leftValue = sort === "columns" ? left.columns : left.rows;
  const rightValue = sort === "columns" ? right.columns : right.rows;
  if (leftValue === undefined) return rightValue === undefined ? 0 : 1;
  if (rightValue === undefined) return -1;
  return rightValue - leftValue || left.name.localeCompare(right.name);
};

export const catalogPageItems = defineResource({
  id: "catalog-page-items",
  input,
  query: async (
    { limit, offset, search, kind, database, schema, sort },
    ctx: DuckDbContext,
  ): Promise<Page<CatalogItem>> => {
    const [all, databases] = await Promise.all([
      ctx.client.listCatalogItems(),
      ctx.client.listDatabases(),
    ]);
    const schemas = await Promise.all(
      databases
        .filter((item) => item.name !== "system" && item.name !== "temp")
        .map((item) => ctx.client.listSchemas(item.name)),
    );
    const needle = search.trim().toLocaleLowerCase();
    const matching = all.filter(
      (item) =>
        (!kind || item.kind === kind) &&
        (!database || item.database === database) &&
        (!schema || item.schema === schema) &&
        (!needle ||
          `${item.name} ${item.database} ${item.schema}`
            .toLocaleLowerCase()
            .includes(needle)),
    );
    matching.sort((left, right) => compare(left, right, sort));
    return {
      items: matching.slice(offset, offset + limit).map((item) => ({
        ...item,
        kindLabel: item.kind[0]?.toUpperCase() + item.kind.slice(1),
        kindIcon: kindIcons[item.kind],
        location: `${item.database}.${item.schema}`,
        indexLabel: item.indexes ? String(item.indexes) : "—",
        rowEstimate:
          item.rows === undefined ? "" : `≈ ${compactCount(item.rows)}`,
      })),
      total: matching.length,
      choices: {
        database: databases
          .filter((item) => item.name !== "system" && item.name !== "temp")
          .map((item) => item.name),
        schema: [...new Set(schemas.flat().map((item) => item.name))].sort(),
      },
      supports: ["kind", "database", "schema", "sort"],
    };
  },
});

export const catalogItem = defineResource({
  id: "catalog-item",
  input: z.object({
    database: z.string(),
    schema: z.string(),
    kind: z.enum(["table", "view", "macro", "sequence"]),
    name: z.string(),
  }),
  query: async ({ database, schema, kind, name }, ctx: DuckDbContext) => {
    const item = (await ctx.client.listCatalogItems()).find(
      (candidate) =>
        candidate.database === database &&
        candidate.schema === schema &&
        candidate.kind === kind &&
        candidate.name === name,
    );
    if (!item)
      throw new Error(`${kind} not found: ${database}.${schema}.${name}`);
    return {
      ...item,
      ...(item.sequence
        ? {
            sequenceTiles: [
              {
                label: "Last value",
                value:
                  item.sequence.last == null
                    ? "Not used"
                    : item.sequence.last.toLocaleString("en-US"),
              },
              { label: "Starts at", value: item.sequence.start },
              { label: "Step", value: item.sequence.increment },
            ],
          }
        : {}),
    };
  },
});
