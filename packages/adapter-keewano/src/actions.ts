import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { KeewanoContext } from "./context.js";
import { grid, MAX_TEXT } from "./results.js";

const input = z.object({ sql: z.string().trim().max(MAX_TEXT).default("") });

export const runSql = defineAction({
  id: "run-sql",
  safe: true,
  input,
  run: async ({ sql }, ctx: KeewanoContext & ActionRuntimeContext) => {
    if (!sql) throw new Error("Enter a SQL query to run.");
    const { report } = await ctx.client.sql(sql, ctx.signal);
    const result = grid(report);
    return { ...result, rowCount: result.rows.length };
  },
});

/** The query editor sends its text as `sql`, whatever the language. */
export const runLua = defineAction({
  id: "run-lua",
  safe: true,
  input,
  run: async ({ sql }, ctx: KeewanoContext & ActionRuntimeContext) => {
    if (!sql) throw new Error("Enter a Lua script to run.");
    const { report } = await ctx.client.lua(sql, ctx.signal);
    const result = grid(report);
    return { ...result, rowCount: result.rows.length };
  },
});
