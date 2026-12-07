import { defineAdapter, pageArtwork } from "@northgraindata/dsui-adapter-sdk";
import { actions, queryFailed, querySucceeded } from "./actions.js";
import { type ClickHouseClient, createClickHouseClient } from "./client.js";
import {
  type ClickHouseConfig,
  structuredSchema,
  urlSchema,
} from "./config.js";
import type { ClickHouseContext } from "./context.js";
import { clickhouseHealth } from "./health.js";
import { clickhouseIconUrl } from "./logo.js";
import { accessPage } from "./pages/access.js";
import { catalogPage } from "./pages/catalog.js";
import { clusterPage, replicaDetailPage } from "./pages/cluster.js";
import { mutationDetailPage, operationsPage } from "./pages/operations.js";
import { overviewPage } from "./pages/overview.js";
import {
  executionDetailPage,
  patternDetailPage,
  queriesPage,
} from "./pages/queries.js";
import { settingsPage } from "./pages/settings.js";
import { sqlPage } from "./pages/sql.js";
import { storagePage } from "./pages/storage.js";
import { tablePage } from "./pages/table.js";
import { presentation } from "./presentation";
import {
  analyzeAvailable,
  catalogPageItems,
  chTableColumns,
  chTablePartitions,
  chTablePreview,
  chTablePreviewColumns,
  tableDetail,
  workbenchSchema,
} from "./resources/catalog.js";
import {
  clusterHosts,
  mergesList,
  mutationDetail,
  mutationsList,
  replicaDetail,
  replicasList,
} from "./resources/ops.js";
import {
  costliestPatterns,
  overviewIssues,
  overviewMetrics,
  recentErrors,
} from "./resources/overview.js";
import {
  executionDetail,
  executionsPage,
  patternDetail,
  patternsPage,
  processesPage,
} from "./resources/queries.js";
import {
  accessRoles,
  accessUsers,
  settingsPageItems,
  storageBackups,
  storageByDatabase,
  storageDetached,
  storageDisks,
  storageLargest,
} from "./resources/server.js";

export function createClickHouseAdapter(
  createClient: (
    config: ClickHouseConfig,
  ) => ClickHouseClient = createClickHouseClient,
) {
  return defineAdapter<ClickHouseContext, ClickHouseConfig>({
    metadata: {
      id: "clickhouse",
      name: "ClickHouse",
      version: "0.1.0",
      author: "DSUI",
      iconUrl: clickhouseIconUrl,
      presentation,
      description:
        "Explore ClickHouse databases, run SQL, and monitor active queries.",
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
            {
              path: "/operations",
              label: "Operations",
              art: pageArtwork("merges"),
            },
            { path: "/sql", label: "SQL", art: pageArtwork("query") },
          ],
        },
        {
          group: "Server",
          items: [
            { path: "/cluster", label: "Cluster", art: pageArtwork("lineage") },
            { path: "/storage", label: "Storage", art: pageArtwork("storage") },
            { path: "/access", label: "Access", art: pageArtwork("users") },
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
      structured: {
        label: "Host and port",
        description:
          "Cloud or self-hosted HTTP(S). HTTPS defaults to 8443; HTTP to 8123. Certificates are PEM text. Headers and settings are JSON objects.",
        schema: structuredSchema,
        contextIdleTimeoutMs: 300_000,
      },
      url: {
        label: "Connection URL",
        description:
          "HTTP(S) URL. Its path is a reverse-proxy prefix; choose the database separately. Do not use native TCP ports or URL query parameters.",
        schema: urlSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config) => {
      const client = createClient(config);
      try {
        await client.execute(
          "SELECT version() AS version, currentUser() AS user",
        );
        return { client, config };
      } catch (error) {
        await client.dispose();
        throw error;
      }
    },
    disposeContext: (ctx) => ctx.client.dispose(),
    latencyBudgetMs: 1000,
    health: clickhouseHealth,
    resources: [
      overviewMetrics,
      overviewIssues,
      costliestPatterns,
      recentErrors,
      processesPage,
      patternsPage,
      patternDetail,
      executionsPage,
      executionDetail,
      catalogPageItems,
      tableDetail,
      chTableColumns,
      chTablePartitions,
      chTablePreview,
      chTablePreviewColumns,
      workbenchSchema,
      analyzeAvailable,
      mutationsList,
      mutationDetail,
      mergesList,
      clusterHosts,
      replicasList,
      replicaDetail,
      storageDisks,
      storageByDatabase,
      storageLargest,
      storageBackups,
      storageDetached,
      accessUsers,
      accessRoles,
      settingsPageItems,
    ],
    actions,
    pages: [
      overviewPage,
      queriesPage,
      patternDetailPage,
      executionDetailPage,
      catalogPage,
      tablePage,
      operationsPage,
      mutationDetailPage,
      sqlPage,
      clusterPage,
      replicaDetailPage,
      storagePage,
      accessPage,
      settingsPage,
    ],
    signals: [querySucceeded, queryFailed],
  });
}
export const clickhouseAdapter = createClickHouseAdapter();
export default clickhouseAdapter;
