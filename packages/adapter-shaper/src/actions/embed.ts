import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { browserUrl } from "../client.js";
import type { ShaperContext } from "../context.js";

type Ctx = ShaperContext & ActionRuntimeContext;

/**
 * What the browser needs to have Shaper draw one dashboard: where Shaper is,
 * and a token that reads that dashboard and nothing else. The API key never
 * leaves the server.
 */
export const embedDashboard = defineAction({
  id: "embed-dashboard",
  input: z.object({ id: z.string().min(1) }),
  run: async ({ id }, ctx: Ctx) => ({
    baseUrl: browserUrl(ctx.config).toString(),
    token: await ctx.client.dashboardToken(id, ctx.signal),
  }),
});

/** Stores SQL as a temporary dashboard, so it can be drawn before saving. */
export const previewDashboard = defineAction({
  id: "preview-dashboard",
  input: z.object({ sql: z.string().min(1) }),
  run: async ({ sql }, ctx: Ctx) => {
    // Shaper stores SQL it cannot run, so it is checked first.
    const checked = await ctx.client.validateDashboard(sql, ctx.signal);
    if (!checked.valid)
      throw new Error(checked.error ?? "Shaper rejected the dashboard SQL");
    return { id: await ctx.client.createPreview(sql, ctx.signal) };
  },
});
