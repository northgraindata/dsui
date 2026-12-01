import {
  defineResource,
  poll,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { readLocalRunLog } from "../artifacts.js";
import type { DbtContext } from "../context.js";
import { loadProject } from "../data.js";
import {
  runFailures,
  runHeader,
  runOf,
  runResults,
  runResultsInput,
  runTimeline,
  testHeader,
  testHistory,
  testSql,
  testTrouble,
} from "../views/details.js";
import { viewOf } from "../views/index.js";
import { resourceView } from "../views/resource.js";

type Context = DbtContext & ResourceRuntimeContext;

const load = async (ctx: Context) => viewOf(await loadProject(ctx));
const node = z.object({ key: z.string().min(1) });
const run = z.object({ id: z.string().min(1) });
const REFRESH = poll("30s");

export const testHistoryResource = defineResource({
  id: "test-history",
  description: "A dbt test's results over the newest runs.",
  input: node,
  query: async ({ key }, ctx: Context) => testHistory(await load(ctx), key),
  refresh: REFRESH,
});

export const resourceViewResource = defineResource({
  id: "resource-view",
  description:
    "One dbt resource: its definition, columns, tests, SQL, last result and history.",
  input: node,
  query: async ({ key }, ctx: Context) => [resourceView(await load(ctx), key)],
  refresh: REFRESH,
});

export const testHeaderResource = defineResource({
  id: "test-header",
  input: node,
  query: async ({ key }, ctx: Context) => [testHeader(await load(ctx), key)],
  refresh: REFRESH,
});

export const testTroubleResource = defineResource({
  id: "test-trouble",
  input: node,
  query: async ({ key }, ctx: Context) => testTrouble(await load(ctx), key),
  refresh: REFRESH,
});

export const testSqlResource = defineResource({
  id: "test-sql",
  description: "The compiled query that returns a dbt test's failing rows.",
  input: node,
  query: async ({ key }, ctx: Context) => testSql(await load(ctx), key),
});

const jobNames = async (ctx: Context) =>
  new Map(
    ((await ctx.cloud?.listJobs()) ?? []).map((job) => [job.id, job.name]),
  );

export const runHeaderResource = defineResource({
  id: "run-header",
  input: run,
  query: async ({ id }, ctx: Context) => {
    const [view, names] = await Promise.all([load(ctx), jobNames(ctx)]);
    return [runHeader(view, id, names)];
  },
  refresh: poll("10s"),
});

export const runResultsResource = defineResource({
  id: "run-node-results",
  description:
    "One dbt run's results, a page at a time, compared with the run before it.",
  input: runResultsInput,
  query: async (input, ctx: Context) => runResults(await load(ctx), input),
  refresh: REFRESH,
});

export const runFailuresResource = defineResource({
  id: "run-failures",
  description: "What failed in one dbt run, with dbt's own messages.",
  input: run,
  query: async ({ id }, ctx: Context) => runFailures(await load(ctx), id),
  refresh: REFRESH,
});

export const runTimelineResource = defineResource({
  id: "run-timeline",
  input: run,
  query: async ({ id }, ctx: Context) => runTimeline(await load(ctx), id),
  refresh: poll("10s"),
});

export const runLogResource = defineResource({
  id: "run-log",
  description: "The log of one dbt run, where dbt or DSUI kept it.",
  input: run,
  query: async ({ id }, ctx: Context) => {
    if (ctx.cloud) return [{ log: (await ctx.cloud.getRunLogs(id)) || "" }];
    const view = await load(ctx);
    const found = runOf(view, id);
    // Only the newest run's log is on disk; CI does not upload one.
    const newest = view.runs[0]?.id === found.id;
    const log =
      ctx.config.method === "local" && newest
        ? await readLocalRunLog(ctx.config)
        : undefined;
    return [
      {
        log:
          log ??
          (ctx.config.method === "push"
            ? "CI uploads artifacts only, so there is no log. Read it in the CI job."
            : "The log of an earlier run is not kept on disk."),
      },
    ];
  },
});
