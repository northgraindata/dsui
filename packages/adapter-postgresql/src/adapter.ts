import { defineAdapter, pageArtwork } from "@northgraindata/dsui-adapter-sdk";
import {
  createExtension,
  dropExtension,
  dropSlot,
  resetSetting,
  setSetting,
} from "./actions/admin.js";
import { cancelQuery, terminateSession } from "./actions/cancel-query.js";
import {
  analyzeTable,
  reindexIndex,
  summarizeTable,
  vacuumTable,
} from "./actions/maintenance.js";
import { analyzeQuery, explainQuery, runQuery } from "./actions/run-query.js";
import { createPostgreSQLClient } from "./client.js";
import {
  createPostgreSQLContext,
  type PostgreSQLConfig,
  type PostgreSQLContext,
  postgresqlConnectionSchema,
} from "./context.js";
import { postgresqlDatasets } from "./datasets.js";
import { postgresqlHealth } from "./health.js";
import { postgresqlIconUrl } from "./logo.js";
import { accessPage } from "./pages/access.js";
import { catalogPage } from "./pages/catalog.js";
import { extensionsPage } from "./pages/extensions.js";
import { objectPage } from "./pages/object.js";
import { overviewPage } from "./pages/overview.js";
import {
  queriesPage,
  sessionDetailPage,
  statementDetailPage,
} from "./pages/queries.js";
import { replicationPage } from "./pages/replication.js";
import { settingsPage } from "./pages/settings.js";
import { sqlPage } from "./pages/sql.js";
import { storagePage } from "./pages/storage.js";
import { presentation } from "./presentation";
import {
  activity,
  sessionBlockers,
  sessionDetail,
  sessionsPage,
  sessionWaiting,
  statementDetail,
  statementsPage,
} from "./resources/activity.js";
import {
  analyzeAvailable,
  catalogObject,
  catalogPageItems,
  objectColumns,
  objectConstraints,
  objectIndexes,
  objectPreview,
  objectPreviewColumns,
  workbenchSchema,
} from "./resources/catalog.js";
import {
  costliestStatements,
  longestSessions,
  overviewIssues,
  overviewMetrics,
} from "./resources/overview.js";
import {
  accessRoles,
  extensionsPageItems,
  replicationArchiver,
  replicationReplicas,
  replicationSlots,
  serverInfo,
  settingsPageItems,
  storageDatabases,
  storageLargest,
  storageSummary,
  storageUnusedIndexes,
} from "./resources/server.js";
import { postgresqlSignals } from "./signals.js";
import { activityFiltersStore } from "./stores/activity-filters.js";
import { queryEditorStore } from "./stores/query-editor.js";

export function createPostgreSQLAdapter() {
  return defineAdapter<PostgreSQLContext, PostgreSQLConfig>({
    metadata: {
      id: "postgresql",
      name: "PostgreSQL",
      version: "0.1.0",
      author: "DSUI",
      description: "Inspect PostgreSQL databases and run SQL queries.",
      iconUrl: postgresqlIconUrl,
      presentation,
      navigation: [
        {
          items: [
            { path: "/", label: "Overview", art: pageArtwork("home") },
            {
              path: "/queries",
              label: "Queries",
              art: pageArtwork("performance"),
            },
            { path: "/catalog", label: "Catalog", art: pageArtwork("tables") },
            { path: "/sql", label: "SQL", art: pageArtwork("query") },
          ],
        },
        {
          group: "Server",
          items: [
            {
              path: "/replication",
              label: "Replication",
              art: pageArtwork("lineage"),
            },
            { path: "/storage", label: "Storage", art: pageArtwork("storage") },
            { path: "/access", label: "Access", art: pageArtwork("users") },
            {
              path: "/extensions",
              label: "Extensions",
              art: pageArtwork("artifacts"),
            },
            {
              path: "/settings",
              label: "Settings",
              art: pageArtwork("deployment"),
            },
          ],
        },
      ],
    },
    connectionMethods: {
      postgresql: {
        label: "PostgreSQL",
        description:
          "Connect to a PostgreSQL server using structured settings. Database is the initial connection target; Database Scope controls whether all accessible databases or only that database are shown.",
        schema: postgresqlConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config) => {
      const client = createPostgreSQLClient(config);
      try {
        await client.serverInfo();
        return createPostgreSQLContext(client, config);
      } catch (error) {
        await client.dispose();
        throw error;
      }
    },
    disposeContext: (ctx) => ctx.dispose(),
    // A network round trip to a managed instance; sub-second is normal.
    latencyBudgetMs: 1_000,
    health: postgresqlHealth,
    datasets: postgresqlDatasets,
    signals: postgresqlSignals,
    stores: [queryEditorStore, activityFiltersStore],
    resources: [
      serverInfo,
      overviewMetrics,
      overviewIssues,
      longestSessions,
      costliestStatements,
      activity,
      sessionsPage,
      sessionDetail,
      sessionBlockers,
      sessionWaiting,
      statementsPage,
      statementDetail,
      catalogPageItems,
      catalogObject,
      objectColumns,
      objectIndexes,
      objectConstraints,
      objectPreview,
      objectPreviewColumns,
      workbenchSchema,
      analyzeAvailable,
      replicationReplicas,
      replicationSlots,
      replicationArchiver,
      storageSummary,
      storageDatabases,
      storageLargest,
      storageUnusedIndexes,
      accessRoles,
      extensionsPageItems,
      settingsPageItems,
    ],
    actions: [
      runQuery,
      explainQuery,
      analyzeQuery,
      cancelQuery,
      terminateSession,
      vacuumTable,
      analyzeTable,
      reindexIndex,
      summarizeTable,
      dropSlot,
      createExtension,
      dropExtension,
      setSetting,
      resetSetting,
    ],
    pages: [
      overviewPage,
      queriesPage,
      sessionDetailPage,
      statementDetailPage,
      catalogPage,
      objectPage,
      sqlPage,
      replicationPage,
      storagePage,
      accessPage,
      extensionsPage,
      settingsPage,
    ],
  });
}

export const postgresqlAdapter = createPostgreSQLAdapter();

export default postgresqlAdapter;
