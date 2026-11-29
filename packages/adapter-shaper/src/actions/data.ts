import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { ShaperContext } from "../context.js";

type Ctx = ShaperContext & ActionRuntimeContext;

export const exportInput = z.object({
  id: z.string().min(1),
  format: z.enum(["pdf", "png", "csv", "xlsx", "json"]),
  /** The dashboard's filter values, so the file matches what is on screen. */
  variables: z
    .record(z.string(), z.union([z.string(), z.array(z.string())]))
    .default({}),
});

/**
 * Prepares a one-time download link for a dashboard export.
 *
 * Shaper issues the link and renders the file when it is opened, so PDF and
 * PNG generation does not hold this request open.
 */
export const exportDashboard = defineAction({
  id: "export-dashboard",
  input: exportInput,
  run: async ({ id, format, variables }, ctx: Ctx) => ({
    url: await ctx.client.requestDownloadUrl(
      id,
      `dashboard.${format}`,
      variables,
      ctx.signal,
    ),
  }),
});

export const downloadQueryInput = z.object({
  sql: z.string().min(1),
  format: z.enum(["csv", "xlsx", "json"]),
});

/** One statement's whole result as a file, which Shaper writes itself. */
export const downloadQuery = defineAction({
  id: "download-query",
  input: downloadQueryInput,
  run: async ({ sql, format }, ctx: Ctx) => {
    const filename = `result.${format}`;
    const bytes = await ctx.client.downloadSql(sql, filename, ctx.signal);
    return { filename, base64: Buffer.from(bytes).toString("base64") };
  },
});
