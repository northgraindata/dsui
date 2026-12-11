import {
  defineAdapter,
  healthReport,
  pageArtwork,
  reachabilityCheck,
} from "@northgraindata/dsui-adapter-sdk";
import {
  cancelQuery,
  estimateQuery,
  runQuery,
  summarizeColumns,
} from "./actions.js";
import { createBigQueryClient } from "./client.js";
import {
  adcConnectionSchema,
  type BigQueryConfig,
  type BigQueryContext,
  keyConnectionSchema,
} from "./context.js";
import { bigqueryIconUrl } from "./icon.js";
import { navigation } from "./navigation.js";
import {
  catalogPage,
  modelPage,
  objectPage,
  routinePage,
} from "./pages/catalog.js";
import { homePage } from "./pages/overview.js";
import { pipelinesPage, schedulePage } from "./pages/pipelines.js";
import { costPage, settingsPage } from "./pages/project.js";
import { queriesPage, queryPage } from "./pages/queries.js";
import { sqlPage } from "./pages/sql.js";
import {
  loadData,
  pauseSchedule,
  resumeSchedule,
  runSchedule,
} from "./pipeline-actions.js";
import * as history from "./resources/history.js";
import * as overview from "./resources/overview.js";
import * as pipelines from "./resources/pipelines.js";
import * as project from "./resources/project.js";
import { routineDetails } from "./resources/routines.js";
import * as core from "./resources.js";

export async function bigqueryHealth(ctx: BigQueryContext) {
  const started = Date.now();
  try {
    await ctx.client.dryRun("SELECT 1");
    return healthReport({
      checks: [reachabilityCheck(true, Date.now() - started)],
      weights: { reachability: 1 },
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    return healthReport({
      checks: [
        {
          ...reachabilityCheck(false),
          detail:
            error instanceof Error ? error.message : "BigQuery unreachable",
        },
      ],
      weights: { reachability: 1 },
    });
  }
}

export function createBigQueryAdapter(createClient = createBigQueryClient) {
  return defineAdapter<BigQueryContext, BigQueryConfig>({
    metadata: {
      id: "bigquery",
      name: "BigQuery",
      version: "0.1.0",
      author: "DSUI",
      iconUrl: bigqueryIconUrl,
      presentation: { category: "Databases" },
      description: "Browse BigQuery datasets, follow queries and run SQL.",
      navigation,
    },
    connectionMethods: {
      "service-account": {
        label: "Service account key",
        description: "A JSON key file that DSUI can read.",
        schema: keyConnectionSchema,
      },
      adc: {
        label: "Application Default Credentials",
        description:
          "The credentials of the machine DSUI runs on, such as a workload identity.",
        schema: adcConnectionSchema,
      },
    },
    context: async (config) => ({
      config,
      client: createClient(config),
      cache: new Map(),
    }),
    latencyBudgetMs: 2_000,
    health: bigqueryHealth,
    resources: [
      core.queriesPage,
      core.queryDetail,
      core.queryText,
      core.queryTiles,
      core.queryRuns,
      core.queryStages,
      core.catalogPage,
      core.columns,
      core.previewRows,
      core.tableDetails,
      core.tableDdl,
      core.workbenchSchema,
      routineDetails,
      history.tableHistory,
      history.tableFreshness,
      history.tableLineage,
      history.tablePartitions,
      history.staleTables,
      overview.homeFailures,
      overview.homeHours,
      overview.homeTiles,
      overview.homeSlowest,
      overview.homeRunning,
      pipelines.scheduleList,
      pipelines.scheduleDetail,
      pipelines.scheduleRuns,
      pipelines.loadJobs,
      project.queryGroups,
      project.slotLoad,
      project.costTiles,
      project.costByDay,
      project.costByUser,
      project.storageByDataset,
      project.settings,
    ],
    actions: [
      runQuery,
      cancelQuery,
      estimateQuery,
      summarizeColumns,
      runSchedule,
      pauseSchedule,
      resumeSchedule,
      loadData,
    ],
    pages: [
      homePage,
      queriesPage,
      queryPage,
      catalogPage,
      objectPage,
      routinePage,
      modelPage,
      pipelinesPage,
      schedulePage,
      sqlPage,
      costPage,
      settingsPage,
    ],
  });
}

export const bigqueryAdapter = createBigQueryAdapter();
export default bigqueryAdapter;
