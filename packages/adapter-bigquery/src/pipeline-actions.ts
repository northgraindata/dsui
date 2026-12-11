import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "./context.js";
import { findTransfer, loadJobs, scheduleList } from "./resources/pipelines.js";

type Context = BigQueryContext & ActionRuntimeContext;

function writable(ctx: Context) {
  if (ctx.config.readOnly) throw new Error("This connection is read-only.");
}

const idInput = z.object({ id: z.string().min(1) });

export const runSchedule = defineAction({
  id: "run-schedule",
  input: idInput,
  run: async ({ id }, ctx: Context) => {
    writable(ctx);
    await ctx.client.runTransfer((await findTransfer(ctx, id)).name);
    ctx.invalidate(scheduleList);
    return { id };
  },
});

const toggle = (actionId: string, disabled: boolean) =>
  defineAction({
    id: actionId,
    input: idInput,
    run: async ({ id }, ctx: Context) => {
      writable(ctx);
      const { name } = await findTransfer(ctx, id);
      await ctx.client.pauseTransfer(name, disabled);
      ctx.invalidate(scheduleList);
      return { id };
    },
  });

export const pauseSchedule = toggle("pause-schedule", true);
export const resumeSchedule = toggle("resume-schedule", false);

export const loadInput = z.object({
  uri: z.string().regex(/^gs:\/\/.+/, "Start with gs://"),
  dataset: z.string().regex(/^\w+$/),
  table: z.string().regex(/^[\w-]+$/),
  format: z.enum(["CSV", "NEWLINE_DELIMITED_JSON", "PARQUET", "AVRO"]),
  write: z.enum(["WRITE_EMPTY", "WRITE_APPEND", "WRITE_TRUNCATE"]),
});

export const loadData = defineAction({
  id: "load-data",
  input: loadInput,
  run: async (
    { uri, dataset, table, format, write }: z.output<typeof loadInput>,
    ctx: Context,
  ) => {
    writable(ctx);
    const job = await ctx.client.load(
      uri,
      { projectId: ctx.config.projectId, datasetId: dataset, tableId: table },
      format,
      write,
    );
    ctx.invalidate(loadJobs);
    return { jobId: job.jobReference.jobId };
  },
});
