import {
  defineResource,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DbtContext } from "../context.js";
import { loadProject } from "../data.js";
import { runControls } from "../views/controls.js";
import { viewOf } from "../views/index.js";
import { planOf } from "../views/plan.js";

type Context = DbtContext & ResourceRuntimeContext;

/** Jobs exist only in dbt Cloud, so only there is the page listed. */
export const hasJobs = defineResource({
  id: "has-jobs",
  query: (_: undefined, ctx: Context) => ctx.config.method === "cloud",
});

export const runControlsResource = defineResource({
  id: "run-controls",
  input: z.object({ id: z.string() }),
  query: async ({ id }, ctx: Context) => ({
    controls: runControls(
      viewOf(await loadProject(ctx)),
      id,
      ctx.config.method,
    ),
  }),
});

/** What the run dialog offers for this connection. */
export const runOptions = defineResource({
  id: "run-options",
  query: async (_: undefined, ctx: Context) => ({
    method: ctx.config.method,
    jobs: ctx.cloud
      ? (await ctx.cloud.listJobs()).map((job) => ({
          id: job.id,
          name: job.name,
        }))
      : [],
    target: ctx.config.method === "local" ? (ctx.config.target ?? "") : "",
  }),
});

/** How many nodes a command with a selection would run, before it starts. */
export const runPlan = defineResource({
  id: "run-plan",
  input: z.object({
    command: z.enum(["build", "run", "test", "compile"]),
    select: z.string().default(""),
  }),
  query: async ({ command, select }, ctx: Context) =>
    planOf(viewOf(await loadProject(ctx)), command, select),
});
