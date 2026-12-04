import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  createConnection,
  createPool,
  createVariable,
  deleteConnection,
  deletePool,
  deleteVariable,
  updateConnection,
  updatePool,
  updateVariable,
} from "./actions/admin.js";
import {
  clearDagRun,
  pauseDag,
  retryDagRun,
  terminateDagRun,
  triggerDag,
  unpauseDag,
} from "./actions/dags.js";
import { clearTask, retryTask } from "./actions/tasks.js";
import { createAirflowClient } from "./client.js";
import {
  type AirflowClient,
  type AirflowConfig,
  type AirflowHttpConfig,
  airflow2ConnectionSchema,
  airflowConnectionSchema,
  createContext,
} from "./context.js";
import { airflowHealth } from "./health.js";
import { airflowJobs, airflowSignals, airflowStores } from "./jobs.js";
import { airflowIconUrl } from "./logo.js";
import { navigation } from "./navigation.js";
import { activityPage } from "./pages/activity.js";
import { assetDetailPage, assetListPage } from "./pages/assets.js";
import {
  connectionsPage,
  poolsPage,
  variablesPage,
} from "./pages/configure.js";
import { dagListPage } from "./pages/dag-list.js";
import { dagDetailPage } from "./pages/dags.js";
import { overviewPage } from "./pages/overview.js";
import { runListPage } from "./pages/run-list.js";
import { dagRunDetailPage, taskInstanceDetailPage } from "./pages/runs.js";
import { presentation } from "./presentation";
import { activity } from "./resources/activity.js";
import {
  assetEventList,
  assetHeader,
  assetLineage,
  assetList,
} from "./resources/assets.js";
import { failingDagCount, fullPoolCount } from "./resources/attention.js";
import {
  connectionList,
  poolCards,
  variableList,
  variableValue,
} from "./resources/configure.js";
import { dagGrid } from "./resources/dag-grid.js";
import { dagAssets, dagCode } from "./resources/dag-page.js";
import {
  dagDetails,
  dagSource,
  dagStructurePreview,
  dags,
  dagTasks,
} from "./resources/dags.js";
import {
  homeChanges,
  homeFailures,
  homeHealth,
  homeHours,
  homePools,
  homeRunning,
} from "./resources/home.js";
import { runs } from "./resources/run-list.js";
import {
  dagOverview,
  dagRunDetails,
  dagRunLogs,
  dagRuns,
  latestDagTaskGraph,
  recentDagRuns,
  taskInstanceDetails,
  taskInstanceGraph,
  taskInstances,
  taskLog,
} from "./resources/runs.js";

export function createAirflowAdapter(
  createClient: (
    config: AirflowHttpConfig,
  ) => AirflowClient = createAirflowClient,
) {
  return defineAdapter({
    metadata: {
      id: "airflow",
      name: "Airflow",
      version: "1.0.0",
      author: "DSUI",
      iconUrl: airflowIconUrl,
      presentation,
      navigation,
      description: "Browse and operate Apache Airflow DAGs, runs, and assets.",
    },
    connectionMethods: {
      airflow: {
        label: "Airflow 3",
        description:
          "Enter the Airflow deployment URL and login credentials. JWT authentication is handled automatically.",
        schema: airflowConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
      "airflow-2": {
        label: "Airflow 2.10",
        description:
          "Enter the Airflow deployment URL and Basic-auth username and password configured for the stable REST API.",
        schema: airflow2ConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config: AirflowConfig) => {
      const clientConfig: AirflowHttpConfig =
        config.method === "airflow-2"
          ? {
              apiVersion: "v1",
              baseUrl: config.baseUrl,
              username: config.username,
              password: config.password,
            }
          : config;
      const client = createClient(clientConfig);
      return createContext(client, config);
    },
    disposeContext: (ctx) => ctx.client.dispose(),
    // A remote HTTP API; a couple of seconds is normal for DAG enumeration.
    latencyBudgetMs: 3_000,
    health: airflowHealth,
    jobs: airflowJobs,
    signals: airflowSignals,
    stores: airflowStores,
    resources: [
      homeHealth,
      homeFailures,
      homeHours,
      homePools,
      homeRunning,
      homeChanges,
      runs,
      dagGrid,
      dagAssets,
      dagCode,
      failingDagCount,
      fullPoolCount,
      dags,
      dagDetails,
      dagSource,
      dagTasks,
      dagStructurePreview,
      dagOverview,
      dagRuns,
      recentDagRuns,
      dagRunDetails,
      dagRunLogs,
      taskInstances,
      taskInstanceGraph,
      latestDagTaskGraph,
      taskInstanceDetails,
      taskLog,
      assetList,
      assetHeader,
      assetLineage,
      assetEventList,
      connectionList,
      variableList,
      variableValue,
      poolCards,
      activity,
    ],
    actions: [
      triggerDag,
      pauseDag,
      unpauseDag,
      terminateDagRun,
      retryDagRun,
      clearDagRun,
      retryTask,
      clearTask,
      createConnection,
      deleteConnection,
      createVariable,
      deleteVariable,
      createPool,
      deletePool,
      updateConnection,
      updateVariable,
      updatePool,
    ],
    pages: [
      overviewPage,
      dagListPage,
      runListPage,
      dagDetailPage,
      dagRunDetailPage,
      taskInstanceDetailPage,
      assetListPage,
      assetDetailPage,
      connectionsPage,
      variablesPage,
      poolsPage,
      activityPage,
    ],
  });
}

export const airflowAdapter = createAirflowAdapter();

export default airflowAdapter;
