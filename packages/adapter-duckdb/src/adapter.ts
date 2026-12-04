import { defineAdapter, pageArtwork } from "@northgraindata/dsui-adapter-sdk";
import { resetSetting, setSetting } from "./actions/config.js";
import {
  installExtension,
  loadExtension,
  reloadExtension,
  restartExtension,
  unloadExtension,
} from "./actions/extensions.js";
import {
  analyzeQuery,
  cancelQuery,
  enableQuackLog,
  explainQuery,
  runQuery,
} from "./actions/run-query.js";
import {
  attachDatabase,
  browseImportFiles,
  checkpointDatabase,
  createIndex,
  createSchema,
  createTable,
  createView,
  detachDatabase,
  dropIndex,
  dropSchema,
  dropTable,
  dropView,
  importData,
  loadData,
  previewData,
  summarizeTable,
} from "./actions/schema.js";
import { createSecret, dropSecret } from "./actions/secrets.js";
import {
  createContext,
  type DuckDbClient,
  type DuckDbConfig,
  type DuckDbContext,
  duckdbConnectionMethods,
} from "./context.js";
import { createDuckDbClient } from "./duckdb-client.js";
import { duckdbHealth } from "./health.js";
import { duckdbIconUrl } from "./logo.js";
import { activityPage, queryHistoryEntryPage } from "./pages/activity.js";
import { catalogPage } from "./pages/catalog.js";
import { settingsPage } from "./pages/config.js";
import { extensionPage, extensionsPage } from "./pages/extensions.js";
import { overviewPage } from "./pages/overview.js";
import { queryPage } from "./pages/query.js";
import { storagePage } from "./pages/storage.js";
import { relationPage } from "./pages/table.js";
import { presentation } from "./presentation";
import {
  columnProfile,
  databaseCards,
  databaseDetails,
  databaseSize,
  databaseStats,
  databaseStorage,
  databases,
  extensionCards,
  functions,
  indexes,
  macros,
  overview,
  recentQueries,
  recentTables,
  relations,
  schemas,
  sequences,
  storageMeter,
  tableColumnList,
  tableColumns,
  tableDdl,
  tableIndexes,
  tablePreview,
  tableRowCounts,
  tables,
  types,
  version,
  viewDdl,
  views,
} from "./resources/catalog.js";
import { catalogItem, catalogPageItems } from "./resources/catalog-page.js";
import { settings, settingsPageItems } from "./resources/config.js";
import {
  extensionCatalog,
  extensionDetails,
  extensionPageItems,
  extensionProfileResource,
  extensions,
} from "./resources/extensions.js";
import {
  quackLogPrompt,
  queryFailureCards,
  queryHealth,
  queryHistory,
  queryHistoryEntry,
  queryOverview,
  slowestQueries,
  slowestQuerySummary,
} from "./resources/history.js";
import {
  memorySummary,
  memoryUsage,
  temporaryFiles,
  temporaryFilesPresent,
} from "./resources/runtime.js";
import { secrets } from "./resources/secrets.js";
import { analyzeAvailable, workbenchSchema } from "./resources/workbench.js";
import { duckdbSignals } from "./signals.js";
import {
  activityFiltersStore,
  fileBrowserStore,
  queryEditorStore,
  queryHistoryStore,
  sessionStore,
  settingsFilterStore,
} from "./stores/index.js";

/**
 * DuckDB adapter factory.
 *
 * Uses the same public SDK as community adapters — no privileged internals.
 * The default client opens an `@duckdb/node-api` instance per connection;
 * pass an explicit factory for callers that must customize construction.
 */
export function createDuckDbAdapter(
  createClient: (config: DuckDbConfig) => DuckDbClient = (config) =>
    createDuckDbClient(config),
) {
  return defineAdapter({
    metadata: {
      id: "duckdb",
      name: "DuckDB",
      version: "0.1.0",
      author: "DSUI",
      description: "Browse DuckDB catalogs, run SQL, and manage extensions.",
      iconUrl: duckdbIconUrl,
      presentation,
      navigation: [
        {
          items: [
            { path: "/", label: "Overview", art: pageArtwork("home") },
            {
              path: "/activity",
              label: "Queries",
              art: pageArtwork("performance"),
            },
            { path: "/catalog", label: "Catalog", art: pageArtwork("tables") },
            { path: "/query", label: "SQL", art: pageArtwork("query") },
          ],
        },
        {
          group: "Instance",
          items: [
            { path: "/storage", label: "Storage", art: pageArtwork("storage") },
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
    connectionMethods: duckdbConnectionMethods,
    context: async (config: DuckDbConfig): Promise<DuckDbContext> => {
      const client = createClient(config);
      try {
        await client.version();
        return createContext(client, config);
      } catch (error) {
        client.dispose();
        throw error;
      }
    },
    disposeContext: (ctx) => ctx.client.dispose(),
    // Local file reads answer in single-digit milliseconds; a budget in the
    // hundreds would flag a healthy database as degraded.
    latencyBudgetMs: 250,
    health: duckdbHealth,
    signals: duckdbSignals,
    stores: [
      sessionStore,
      queryEditorStore,
      fileBrowserStore,
      activityFiltersStore,
      settingsFilterStore,
      queryHistoryStore,
    ],
    resources: [
      version,
      overview,
      databases,
      catalogPageItems,
      catalogItem,
      databaseCards,
      databaseDetails,
      databaseSize,
      databaseStats,
      databaseStorage,
      schemas,
      tables,
      tableRowCounts,
      recentTables,
      recentQueries,
      storageMeter,
      relations,
      tableColumns,
      tableColumnList,
      tableIndexes,
      tablePreview,
      tableDdl,
      viewDdl,
      columnProfile,
      views,
      sequences,
      indexes,
      macros,
      functions,
      types,
      extensions,
      extensionCards,
      extensionDetails,
      extensionPageItems,
      extensionCatalog,
      extensionProfileResource,
      settings,
      settingsPageItems,
      secrets,
      queryHistory,
      queryHistoryEntry,
      queryHealth,
      queryFailureCards,
      queryOverview,
      quackLogPrompt,
      slowestQueries,
      slowestQuerySummary,
      memorySummary,
      memoryUsage,
      temporaryFiles,
      temporaryFilesPresent,
      workbenchSchema,
      analyzeAvailable,
    ],
    actions: [
      runQuery,
      explainQuery,
      analyzeQuery,
      enableQuackLog,
      cancelQuery,
      attachDatabase,
      checkpointDatabase,
      browseImportFiles,
      detachDatabase,
      createSchema,
      dropSchema,
      createTable,
      dropTable,
      createView,
      dropView,
      createIndex,
      dropIndex,
      importData,
      loadData,
      previewData,
      summarizeTable,
      installExtension,
      loadExtension,
      unloadExtension,
      reloadExtension,
      restartExtension,
      setSetting,
      resetSetting,
      createSecret,
      dropSecret,
    ],
    pages: [
      overviewPage,
      catalogPage,
      relationPage,
      queryPage,
      storagePage,
      settingsPage,
      extensionsPage,
      extensionPage,
      activityPage,
      queryHistoryEntryPage,
    ],
  });
}

export const duckdbAdapter = createDuckDbAdapter();

export default duckdbAdapter;
