import {
  defineAdapter,
  healthReport,
  reachabilityCheck,
} from "@northgraindata/dsui-adapter-sdk";
import { runLua, runSql } from "./actions.js";
import * as analysis from "./analysis.js";
import { createKeewanoClient } from "./client.js";
import {
  type KeewanoConfig,
  type KeewanoContext,
  keewanoConnectionSchema,
} from "./context.js";
import { keewanoIconUrl } from "./logo.js";
import { navigation } from "./navigation.js";
import { pages } from "./pages.js";
import * as resources from "./resources.js";

export async function keewanoHealth(ctx: KeewanoContext) {
  const started = Date.now();
  try {
    await ctx.client.me();
    const project = await ctx.client.project();
    return healthReport({
      checks: [
        reachabilityCheck(true, Date.now() - started),
        {
          id: "project",
          label: "Token can read the project",
          ok: true,
          detail: project.name,
        },
      ],
      weights: { reachability: 1, project: 0 },
      latencyMs: Date.now() - started,
    });
  } catch (error) {
    return healthReport({
      checks: [
        {
          ...reachabilityCheck(false),
          detail:
            error instanceof Error ? error.message : "Keewano unreachable",
        },
      ],
      weights: { reachability: 1 },
      latencyMs: Date.now() - started,
    });
  }
}

export default defineAdapter<KeewanoContext, KeewanoConfig>({
  metadata: {
    id: "keewano",
    name: "Keewano",
    version: "0.1.0",
    author: "DSUI",
    iconUrl: keewanoIconUrl,
    description: "Explore event types, query event streams and run reports.",
    presentation: { category: "Databases" },
    navigation,
  },
  connectionMethods: {
    token: {
      label: "Personal access token",
      description: "Reads one project. A project API key will not work here.",
      schema: keewanoConnectionSchema,
    },
  },
  context: async (config) => ({ client: createKeewanoClient(config) }),
  latencyBudgetMs: 3_000,
  health: keewanoHealth,
  resources: [
    resources.overview,
    resources.eventTypesPage,
    resources.reportsPage,
    resources.reportDetails,
    resources.reportRows,
    resources.kpi,
    resources.retention,
    resources.workbenchSchema,
    resources.sqlQuery,
    resources.luaQuery,
    analysis.queryGuide,
    analysis.behaviorDigest,
    analysis.dataTable,
    analysis.engagementReport,
    analysis.economyReport,
    analysis.progressionReport,
  ],
  actions: [runSql, runLua],
  pages,
});
