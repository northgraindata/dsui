import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  cancelBackfill,
  launchJob,
  materializeAsset,
  reloadLocation,
  startSchedule,
  startSensor,
  stopSchedule,
  stopSensor,
  terminateRun,
} from "./actions.js";
import { createDagsterClient } from "./client.js";
import {
  type DagsterConfig,
  dagsterBasicConnectionSchema,
  dagsterConnectionSchema,
  dagsterPlusConnectionSchema,
} from "./context.js";
import { rangeSeconds, usageFromRuns, workloadsFromRuns } from "./costs.js";
import { dagsterHealth } from "./health.js";
import { dagsterIconUrl } from "./logo.js";
import { navigation } from "./navigation.js";
import {
  assetPage,
  assetsPage,
  automationPage,
  deploymentPage,
  jobPage,
  jobsPage,
  lineagePage,
  overviewPage,
  runPage,
  runsPage,
} from "./pages.js";
import {
  brokenLocationsCount,
  failingAutomationCount,
  failingRunsCount,
  homeAssets,
  homeFailures,
  homeHealth,
  homeHours,
  homePools,
  homeRunning,
  homeTimeline,
} from "./resources/home.js";
import {
  assetsPage as assetsListPage,
  automationPage as automationListPage,
  backfillsPage,
  codeLocationsList,
  concurrencyList,
  daemonsList,
  jobsPage as jobsListPage,
  runsPage as runsListPage,
} from "./resources/lists.js";
import {
  assetChecks,
  assetDetails,
  assetDownstream,
  assetGraph,
  assetHistory,
  assetJobs,
  assetLineage,
  assets,
  assetUpstream,
  jobAssets,
  jobDetails,
  jobGraph,
  jobRuns,
  jobs,
  overview,
  runAssets,
  runDetails,
  runGraph,
  runLogs,
  runs,
  schedules,
  sensors,
} from "./resources.js";

export const dagsterAdapter = defineAdapter({
  metadata: {
    id: "dagster",
    name: "Dagster",
    version: "0.1.0",
    author: "DSUI",
    iconUrl: dagsterIconUrl,
    presentation: { category: "Orchestration" },
    description:
      "Browse Dagster asset lineage, checks, jobs, automation, and runs.",
    navigation,
  },
  connectionMethods: {
    dagster: {
      label: "Open source",
      description: "Connect to a Dagster webserver without API authentication.",
      schema: dagsterConnectionSchema,
      contextIdleTimeoutMs: 300_000,
    },
    "dagster-basic": {
      label: "Self-hosted (Basic auth)",
      description:
        "Connect through a reverse proxy that requires HTTP Basic authentication.",
      schema: dagsterBasicConnectionSchema,
      contextIdleTimeoutMs: 300_000,
    },
    "dagster-plus": {
      label: "Dagster+",
      description: "Enter your deployment URL and a Dagster+ user API token.",
      schema: dagsterPlusConnectionSchema,
      contextIdleTimeoutMs: 300_000,
    },
  },
  context: async (config: DagsterConfig) => ({
    client: createDagsterClient(config),
    plus: config.method === "dagster-plus",
  }),
  latencyBudgetMs: 3_000,
  health: dagsterHealth,
  costs: {
    usage: async (range, ctx) =>
      ctx.plus
        ? usageFromRuns(
            await ctx.client.listRunUsage(rangeSeconds(range)),
            range,
          )
        : {
            status: "not-billed",
            reason: "Open source Dagster has no bill.",
          },
    workloads: async ({ range, limit }, ctx) =>
      ctx.plus
        ? workloadsFromRuns(
            await ctx.client.listRunUsage(rangeSeconds(range)),
            range,
            limit,
          )
        : [],
  },
  resources: [
    assets,
    assetGraph,
    assetDetails,
    assetLineage,
    assetUpstream,
    assetDownstream,
    assetChecks,
    assetHistory,
    assetJobs,
    overview,
    jobs,
    jobDetails,
    jobGraph,
    jobAssets,
    runs,
    jobRuns,
    runDetails,
    runGraph,
    runAssets,
    runLogs,
    schedules,
    sensors,
    failingRunsCount,
    failingAutomationCount,
    brokenLocationsCount,
    homeHealth,
    homeFailures,
    homeHours,
    homeTimeline,
    homeRunning,
    homeAssets,
    homePools,
    runsListPage,
    backfillsPage,
    assetsListPage,
    jobsListPage,
    automationListPage,
    codeLocationsList,
    daemonsList,
    concurrencyList,
  ],
  actions: [
    launchJob,
    materializeAsset,
    terminateRun,
    startSchedule,
    stopSchedule,
    startSensor,
    stopSensor,
    reloadLocation,
    cancelBackfill,
  ],
  pages: [
    overviewPage,
    runsPage,
    runPage,
    lineagePage,
    assetsPage,
    assetPage,
    jobsPage,
    jobPage,
    automationPage,
    deploymentPage,
  ],
});

export default dagsterAdapter;
