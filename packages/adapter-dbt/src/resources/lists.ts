import {
  defineResource,
  poll,
  type ResourceRuntimeContext,
} from "@northgraindata/dsui-adapter-sdk";
import type { DbtContext } from "../context.js";
import { loadProject } from "../data.js";
import { catalogView } from "../views/catalog.js";
import { overview } from "../views/home.js";
import { viewOf } from "../views/index.js";
import {
  jobListInput,
  jobPage,
  runListInput,
  runPage,
  testListInput,
  testPage,
} from "../views/lists.js";

type Context = DbtContext & ResourceRuntimeContext;

const load = async (ctx: Context) => viewOf(await loadProject(ctx));

const jobsOf = async (ctx: Context) => (ctx.cloud ? ctx.cloud.listJobs() : []);
const jobNames = async (ctx: Context) =>
  new Map((await jobsOf(ctx)).map((job) => [job.id, job.name]));

const REFRESH = poll("30s");

/** What says which project this is, however it is connected. */
async function projectLine(ctx: Context): Promise<string[]> {
  const { config } = ctx;
  if (config.method === "local") return [config.projectPath];
  if (config.method === "push") return ["History: 14 days, up to 500 runs"];
  const account = await ctx.cloud?.getAccount();
  return [`Account ${account?.name ?? config.accountId}`];
}

export const overviewPageResource = defineResource({
  id: "overview-page",
  description:
    "The dbt project now: what is failing, source freshness, the latest build, the slowest models and, in dbt Cloud, what is running.",
  query: async (_: undefined, ctx: Context) => {
    const [view, line, names] = await Promise.all([
      load(ctx),
      projectLine(ctx),
      jobNames(ctx),
    ]);
    const version = view.project?.dbtVersion;
    return [
      overview(
        view,
        ctx.config.method,
        version ? [...line, `dbt ${version}`] : line,
        names,
      ),
    ];
  },
  refresh: poll("2s"),
});

export const catalogViewResource = defineResource({
  id: "catalog-view",
  description:
    "Every resource of the dbt project with its type, folder, dependencies, tests, last result and recent history.",
  query: async (_: undefined, ctx: Context) => [
    catalogView(await load(ctx), ctx.config.method),
  ],
  refresh: REFRESH,
});

export const testList = defineResource({
  id: "test-list",
  input: testListInput,
  query: async (input, ctx: Context) =>
    testPage(await load(ctx), input, ctx.config.method !== "push"),
  refresh: REFRESH,
});

export const runList = defineResource({
  id: "run-list",
  input: runListInput,
  query: async (input, ctx: Context) =>
    runPage(await load(ctx), input, await jobNames(ctx), ctx.config.method),
  refresh: poll("10s"),
});

export const jobList = defineResource({
  id: "job-list",
  input: jobListInput,
  query: async (input, ctx: Context) =>
    jobPage(await load(ctx), await jobsOf(ctx), input),
  refresh: REFRESH,
});

const latestFailures = async (ctx: Context, tests: boolean) => {
  const view = await load(ctx);
  return [...view.latest].filter(
    ([node, found]) =>
      view.testByKey.has(node) === tests &&
      (found.result.status === "error" || found.result.status === "fail"),
  ).length;
};

export const failingModelCount = defineResource({
  id: "failing-model-count",
  query: (_: undefined, ctx: Context) => latestFailures(ctx, false),
  refresh: REFRESH,
});

export const failingTestCount = defineResource({
  id: "failing-test-count",
  query: (_: undefined, ctx: Context) => latestFailures(ctx, true),
  refresh: REFRESH,
});
