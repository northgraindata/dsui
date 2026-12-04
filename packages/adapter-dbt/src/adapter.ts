import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import { runBuild } from "./actions/build.js";
import { downloadArtifact } from "./actions/download.js";
import { exportDocs } from "./actions/export-docs.js";
import { retryJob, triggerJob } from "./actions/jobs.js";
import { execute } from "./actions/local.js";
import { cancelRun } from "./actions/runs.js";
import { createContext, dbtConnectionMethods } from "./context.js";
import { dbtHealth } from "./health.js";
import { dbtJobs, dbtSignals, dbtStores } from "./jobs.js";
import { dbtIconUrl } from "./logo.js";
import { navigation } from "./navigation.js";
import { artifactDetailPage, artifactsPage } from "./pages/artifacts.js";
import {
  resourcePage,
  runDetailPage,
  testDetailPage,
} from "./pages/details.js";
import { docsEntryPage, docsPage } from "./pages/docs.js";
import { overviewPage } from "./pages/home.js";
import { catalogPage, jobsPage, runsPage, testsPage } from "./pages/lists.js";
import { presentation } from "./presentation";
import {
  artifactDetail,
  artifacts,
  modelColumns,
  modelDetail,
  modelLineage,
  models,
  runGraph,
} from "./resources/artifacts.js";
import { sources, tests } from "./resources/catalog.js";
import { jobs, projects } from "./resources/cloud.js";
import {
  hasJobs,
  runControlsResource,
  runOptions,
  runPlan,
} from "./resources/connection.js";
import { dashboard, recentRuns } from "./resources/dashboard.js";
import {
  resourceViewResource,
  runFailuresResource,
  runHeaderResource,
  runLogResource,
  runResultsResource,
  runTimelineResource,
  testHeaderResource,
  testHistoryResource,
  testSqlResource,
  testTroubleResource,
} from "./resources/details.js";
import { docsResource, docsSqlResource } from "./resources/docs.js";
import {
  catalogRelations,
  freshnessRows,
  graphSummaryRows,
  manifestOverview,
  osiOverview,
  runResultRows,
  runResultsOverview,
  semanticMetrics,
  semanticModels,
  semanticOverview,
  semanticSavedQueries,
} from "./resources/explorers.js";
import {
  artifactExcerptResource,
  artifactHeaderResource,
  artifactList,
  artifactSummaryResource,
  runFiles,
} from "./resources/files.js";
import {
  catalogViewResource,
  failingModelCount,
  failingTestCount,
  jobList,
  overviewPageResource,
  runList,
  testList,
} from "./resources/lists.js";
import { overview } from "./resources/overview.js";
import { runArtifacts, runDetail, runLogs } from "./resources/run-detail.js";
import { runs } from "./resources/runs.js";
import { dbtRoutes } from "./routes.js";
import { dbtRunStore } from "./stores/runs.js";

export function createDbtAdapter() {
  return defineAdapter({
    metadata: {
      id: "dbt",
      name: "dbt",
      version: "0.1.0",
      author: "DSUI",
      description: "Browse and operate dbt Cloud and local projects.",
      iconUrl: dbtIconUrl,
      navigation,
      presentation,
    },
    connectionMethods: dbtConnectionMethods,
    context: createContext,
    // Cloud round trips dominate; a local project reports near-zero latency.
    latencyBudgetMs: 2_000,
    health: dbtHealth,
    jobs: dbtJobs,
    signals: dbtSignals,
    routes: dbtRoutes,
    stores: [dbtRunStore, ...dbtStores],
    resources: [
      runFailuresResource,
      overviewPageResource,
      resourceViewResource,
      runFiles,
      runControlsResource,
      docsResource,
      docsSqlResource,
      artifactList,
      artifactHeaderResource,
      artifactSummaryResource,
      artifactExcerptResource,
      catalogViewResource,
      testList,
      runList,
      jobList,
      failingModelCount,
      failingTestCount,
      hasJobs,
      runOptions,
      runPlan,
      testHistoryResource,
      testHeaderResource,
      testTroubleResource,
      testSqlResource,
      runHeaderResource,
      runResultsResource,
      runTimelineResource,
      runLogResource,
      overview,
      projects,
      jobs,
      runs,
      runDetail,
      runLogs,
      runArtifacts,
      artifactDetail,
      artifacts,
      models,
      modelDetail,
      modelColumns,
      modelLineage,
      runGraph,
      sources,
      tests,
      dashboard,
      recentRuns,
      manifestOverview,
      semanticOverview,
      semanticModels,
      semanticMetrics,
      semanticSavedQueries,
      catalogRelations,
      freshnessRows,
      graphSummaryRows,
      osiOverview,
      runResultsOverview,
      runResultRows,
    ],
    actions: [
      triggerJob,
      cancelRun,
      execute,
      runBuild,
      downloadArtifact,
      exportDocs,
      retryJob,
    ],
    pages: [
      overviewPage,
      catalogPage,
      resourcePage,
      testsPage,
      testDetailPage,
      runsPage,
      runDetailPage,
      jobsPage,
      docsPage,
      docsEntryPage,
      artifactsPage,
      artifactDetailPage,
    ],
  });
}

export const dbtAdapter = createDbtAdapter();

export default dbtAdapter;
