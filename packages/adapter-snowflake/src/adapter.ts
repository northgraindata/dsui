import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import {
  cancelQuery,
  executeTask,
  explainQuery,
  pausePipe,
  refreshDynamicTable,
  resizeWarehouse,
  resumeComputePool,
  resumePipe,
  resumeTask,
  resumeWarehouse,
  runQuery,
  setWarehouseAutoSuspend,
  suspendComputePool,
  suspendTask,
  suspendWarehouse,
} from "./actions.js";
import { createTtlCache } from "./cache.js";
import { createSnowflakeClient } from "./client.js";
import {
  type SnowflakeConfig,
  type SnowflakeContext,
  snowflakeJwtConnectionSchema,
  snowflakePasswordConnectionSchema,
} from "./context.js";
import { snowflakeHealth } from "./health.js";
import { snowflakeIconUrl } from "./icon.js";
import { navigation } from "./navigation.js";
import {
  computePage,
  costPage,
  governancePage,
  settingsPage,
  warehouseDetailPage,
} from "./pages/account.js";
import { catalogPage, objectPage } from "./pages/catalog.js";
import { ingestionPage } from "./pages/ingestion.js";
import { overviewPage } from "./pages/overview.js";
import {
  queriesPage as queriesViewPage,
  queryDetailPage,
} from "./pages/queries.js";
import { sqlPage } from "./pages/sql.js";
import { taskPage, transformationPage } from "./pages/transformation.js";
import {
  homeFailures,
  homeMetrics,
  homeRunningQueries,
  homeSlowestQueries,
} from "./resources/home.js";
import {
  catalogPage as catalogListPage,
  computePoolsList,
  copyHistoryPage,
  dynamicTablesList,
  parametersList,
  pipesList,
  queriesPage as queriesListPage,
  resourceMonitorsList,
  rolesList,
  taskDetail,
  taskSql,
  tasksPage,
  usersPage,
  warehousesPage,
} from "./resources/lists.js";
import { workbenchSchema } from "./resources/workbench.js";
import {
  activity,
  capabilities,
  columns,
  creditsByDay,
  creditsByWarehouse,
  databases,
  previewRows,
  queryDetail,
  queryText,
  relationDdl,
  relationDetails,
  relations,
  schemas,
  serverInfo,
  slowQueries,
  storageByDatabase,
  usageSummary,
  warehouseDetail,
  warehouseLoad,
  warehouses,
} from "./resources.js";
import { snowflakeSignals } from "./signals.js";

export function createSnowflakeAdapter(createClient = createSnowflakeClient) {
  return defineAdapter<SnowflakeContext, SnowflakeConfig>({
    metadata: {
      id: "snowflake",
      name: "Snowflake",
      version: "0.1.0",
      author: "DSUI",
      iconUrl: snowflakeIconUrl,
      presentation: { category: "Databases" },
      description: "Browse Snowflake catalogs and run SQL queries.",
      navigation,
    },
    connectionMethods: {
      jwt: {
        label: "Key pair authentication (JWT)",
        description: "Authenticate with a private key file available to DSUI.",
        schema: snowflakeJwtConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
      password: {
        label: "Password-based authentication",
        description:
          "Use a Snowflake password. Authenticator app MFA is not supported by this method.",
        schema: snowflakePasswordConnectionSchema,
        contextIdleTimeoutMs: 300_000,
      },
    },
    context: async (config) => {
      const client = await createClient(config);
      try {
        const visibleWarehouses = await client.listWarehouses();
        const defaultWarehouse = config.warehouse ?? visibleWarehouses[0]?.name;
        if (!defaultWarehouse) {
          throw new Error(
            "No warehouse is visible to the configured Snowflake role.",
          );
        }
        await client.selectWarehouse(defaultWarehouse);
        await client.serverInfo();
        const clients = new Map<string, Promise<typeof client>>([
          [defaultWarehouse, Promise.resolve(client)],
        ]);
        const cache = createTtlCache();
        return {
          client,
          cache,
          config,
          defaultWarehouse,
          getClient(warehouse: string) {
            const existing = clients.get(warehouse);
            if (existing) return existing;
            const next = createClient({ ...config, warehouse }).then(
              async (selected) => {
                try {
                  await selected.serverInfo();
                  return selected;
                } catch (error) {
                  await selected.dispose();
                  throw error;
                }
              },
            );
            clients.set(warehouse, next);
            next.catch(() => clients.delete(warehouse));
            return next;
          },
          async dispose() {
            const settled = await Promise.allSettled(clients.values());
            await Promise.all(
              settled.flatMap((result) =>
                result.status === "fulfilled" ? [result.value.dispose()] : [],
              ),
            );
            clients.clear();
            cache.clear();
          },
        };
      } catch (error) {
        await client.dispose();
        throw error;
      }
    },
    disposeContext: (ctx) => ctx.dispose(),
    latencyBudgetMs: 2_000,
    health: snowflakeHealth,
    costs: {
      usage: (range, ctx) => ctx.client.costUsage(range),
      workloads: (input, ctx) => ctx.client.costWorkloads(input),
      findings: async (ctx) =>
        ctx.client.costFindings(await ctx.client.listWarehouses()),
    },
    resources: [
      serverInfo,
      capabilities,
      usageSummary,
      creditsByDay,
      creditsByWarehouse,
      storageByDatabase,
      slowQueries,
      relationDetails,
      relationDdl,
      activity,
      queryDetail,
      queryText,
      databases,
      warehouses,
      warehouseDetail,
      warehouseLoad,
      schemas,
      relations,
      columns,
      previewRows,
      homeFailures,
      homeMetrics,
      homeRunningQueries,
      homeSlowestQueries,
      queriesListPage,
      catalogListPage,
      copyHistoryPage,
      pipesList,
      tasksPage,
      taskDetail,
      taskSql,
      dynamicTablesList,
      warehousesPage,
      computePoolsList,
      resourceMonitorsList,
      usersPage,
      rolesList,
      parametersList,
      workbenchSchema,
    ],
    actions: [
      runQuery,
      explainQuery,
      cancelQuery,
      suspendWarehouse,
      resumeWarehouse,
      resizeWarehouse,
      setWarehouseAutoSuspend,
      pausePipe,
      resumePipe,
      executeTask,
      suspendTask,
      resumeTask,
      refreshDynamicTable,
      suspendComputePool,
      resumeComputePool,
    ],
    signals: snowflakeSignals,
    pages: [
      overviewPage,
      queriesViewPage,
      queryDetailPage,
      catalogPage,
      objectPage,
      ingestionPage,
      transformationPage,
      taskPage,
      sqlPage,
      computePage,
      warehouseDetailPage,
      costPage,
      governancePage,
      settingsPage,
    ],
  });
}

export const snowflakeAdapter = createSnowflakeAdapter();
export default snowflakeAdapter;
