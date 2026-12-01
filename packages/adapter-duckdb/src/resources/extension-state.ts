import {
  defineResource,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";
import { extensionRows } from "./extension-model.js";

export const extensions = defineResource({
  id: "extensions",
  query: (_input: undefined, ctx: DuckDbContext) => ctx.client.listExtensions(),
  refresh: poll("60s"),
});

export const extensionDetails = defineResource({
  id: "extension-details",
  input: z.object({ name: z.string() }),
  query: async ({ name }, ctx: DuckDbContext) => {
    const extension = (await ctx.client.listExtensions()).find(
      (candidate) => candidate.name === name,
    );
    if (!extension) throw new Error(`Extension not found: ${name}`);
    return extension;
  },
});

export const extensionCatalog = defineResource({
  id: "extension-catalog",
  query: async (_: undefined, ctx: DuckDbContext) =>
    extensionRows(await ctx.client.listExtensions()),
});

export const extensionPageItems = defineResource({
  id: "extension-page-items",
  input: pageInput.extend({ state: z.string().default("") }),
  query: async ({ search, state, offset, limit }, ctx: DuckDbContext) => {
    const rows = extensionRows(await ctx.client.listExtensions())
      .filter(
        (row) =>
          (!state || row.status === state) &&
          (!search ||
            `${row.name} ${row.description}`
              .toLowerCase()
              .includes(search.toLowerCase())),
      )
      .sort(
        (a, b) =>
          Number(b.loaded) - Number(a.loaded) ||
          Number(b.installed) - Number(a.installed) ||
          a.name.localeCompare(b.name),
      );
    return {
      items: rows.slice(offset, offset + limit),
      total: rows.length,
      supports: ["state"],
    };
  },
  refresh: poll("60s"),
});
