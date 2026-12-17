import { defineAdapter } from "@northgraindata/dsui-adapter-sdk";
import { deployApplication, restartApplication } from "./actions.js";
import {
  type CoolifyContext,
  type CoolifyContextConfig,
  coolifyConnectionSchema,
  createCoolifyContext,
} from "./context.js";
import { coolifyHealth } from "./health.js";
import { coolifyIconUrl } from "./logo.js";
import { overviewPage } from "./pages.js";
import {
  applications,
  databases,
  deployments,
  overview,
  servers,
  services,
} from "./resources.js";

export default defineAdapter<CoolifyContext, CoolifyContextConfig>({
  metadata: {
    id: "coolify",
    name: "Coolify",
    version: "0.1.0",
    author: "DSUI",
    description:
      "Browse a self-hosted Coolify and deploy or restart its applications.",
    iconUrl: coolifyIconUrl,
    presentation: { category: "Infrastructure" },
  },
  connectionMethods: {
    coolify: {
      label: "API token",
      description:
        "Enter the address of your Coolify and an API token. A read-only token is enough to browse.",
      schema: coolifyConnectionSchema,
      contextIdleTimeoutMs: 300_000,
    },
  },
  context: createCoolifyContext,
  latencyBudgetMs: 3_000,
  health: coolifyHealth,
  resources: [
    overview,
    servers,
    applications,
    services,
    databases,
    deployments,
  ],
  actions: [deployApplication, restartApplication],
  pages: [overviewPage],
});
