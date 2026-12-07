import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  createApp,
  deleteApp,
  moveDashboard,
  updateApp,
  validateDashboard,
} from "./actions/apps.js";
import { downloadQuery, exportDashboard } from "./actions/data.js";
import { embedDashboard, previewDashboard } from "./actions/embed.js";
import { runQuery } from "./actions/sql.js";
import { createShaperClient } from "./client.js";
import {
  createContext,
  type ShaperClient,
  type ShaperConfig,
  type ShaperHttpConfig,
  shaperConnectionSchema,
} from "./context.js";
import { shaperHealth } from "./health.js";
import { shaperJobs, shaperSignals, shaperStores } from "./jobs.js";
import { shaperIconUrl } from "./logo.js";
import { navigation } from "./navigation.js";
import {
  dashboardEditPage,
  dashboardNewPage,
  dashboardViewPage,
  taskNewPage,
  taskViewPage,
} from "./pages/apps.js";
import { dashboardListPage, taskListPage } from "./pages/lists.js";
import { overviewPage } from "./pages/overview.js";
import { queryPage } from "./pages/query.js";
import { app, dashboards, folders, tasks } from "./resources/apps.js";
import { dashboardSummary } from "./resources/dashboard.js";
import {
  dashboardList,
  failingTaskCount,
  homeChanged,
  homeFailures,
  homeHeader,
  homeNext,
  taskList,
} from "./resources/lists.js";
import { databases, relations, schemas } from "./resources/schema.js";
import { schemaTree } from "./resources/schema-tree.js";
import { sqlPreview } from "./resources/sql.js";

export function createShaperAdapter(
  createClient: (config: ShaperHttpConfig) => ShaperClient = createShaperClient,
) {
  return defineAdapter({
    metadata: {
      id: "shaper",
      name: "Shaper",
      version: "1.0.0",
      author: "DSUI",
      iconUrl: shaperIconUrl,
      navigation,
      presentation: { category: "Analytics" },
      description:
        "Browse, edit and operate Shaper dashboards, tasks and SQL over its API.",
    },
    connectionMethods: {
      api: {
        label: "API key",
        description:
          "Enter the Shaper server URL and an API key. Create the key in Shaper under API keys; it needs deploy, schema:read, data:query and jwt permissions. Dashboards are drawn in your browser by Shaper itself, so if the browser reaches Shaper at another address than DSUI's server does, enter that one as the public URL.",
        schema: shaperConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config: ShaperConfig) =>
      createContext(createClient(config), config),
    disposeContext: (ctx) => ctx.client.dispose(),
    latencyBudgetMs: 3_000,
    health: shaperHealth,
    jobs: shaperJobs,
    signals: shaperSignals,
    stores: shaperStores,
    resources: [
      homeHeader,
      homeFailures,
      failingTaskCount,
      homeNext,
      homeChanged,
      dashboardList,
      taskList,
      dashboards,
      tasks,
      app,
      folders,
      dashboardSummary,
      sqlPreview,
      schemaTree,
      databases,
      schemas,
      relations,
    ],
    actions: [
      runQuery,
      downloadQuery,
      createApp,
      updateApp,
      moveDashboard,
      deleteApp,
      validateDashboard,
      exportDashboard,
      embedDashboard,
      previewDashboard,
    ],
    pages: [
      overviewPage,
      dashboardListPage,
      dashboardNewPage,
      dashboardViewPage,
      dashboardEditPage,
      taskListPage,
      taskNewPage,
      taskViewPage,
      queryPage,
    ],
  });
}

export const shaperAdapter = createShaperAdapter();

export default shaperAdapter;
