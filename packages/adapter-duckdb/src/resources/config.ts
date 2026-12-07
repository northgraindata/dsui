import {
  defineResource,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";

export const settings = defineResource({
  id: "settings",
  input: z.object({ search: z.string().optional() }),
  query: ({ search }, ctx: DuckDbContext) =>
    ctx.client.listSettings(search ?? ""),
  refresh: poll("60s"),
});

export const settingsPageItems = defineResource({
  id: "settings-page-items",
  input: pageInput.extend({ scope: z.string().default("") }),
  query: async ({ search, scope, offset, limit }, ctx: DuckDbContext) => {
    const all = await ctx.client.listSettings(search);
    const filtered = all.filter((item) => !scope || item.scope === scope);
    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        ...item,
        scopeLabel:
          item.scope === "LOCAL"
            ? "This session"
            : item.scope === "GLOBAL"
              ? "Global"
              : item.scope || "—",
      })),
      total: filtered.length,
      supports: ["scope"],
    };
  },
  refresh: poll("60s"),
});
