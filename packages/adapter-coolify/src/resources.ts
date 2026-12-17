import { defineResource, poll } from "@northgraindata/dsui-adapter-sdk";
import type { CoolifyContext } from "./context.js";

function serverState(item: {
  is_reachable?: boolean | null;
  is_usable?: boolean | null;
}) {
  if (item.is_reachable === false) return "Unreachable";
  if (item.is_usable === false) return "Not usable";
  return "Reachable";
}

export const overview = defineResource({
  id: "overview",
  description: "Coolify version and how many of each thing it runs.",
  query: async (_: undefined, ctx: CoolifyContext) => {
    const [version, servers, applications, services, databases] =
      await Promise.all([
        ctx.client.version(),
        ctx.client.servers(),
        ctx.client.applications(),
        ctx.client.services(),
        ctx.client.databases(),
      ]);
    return {
      version,
      servers: servers.length,
      applications: applications.length,
      services: services.length,
      databases: databases.length,
    };
  },
});

export const servers = defineResource({
  id: "servers",
  description: "Servers Coolify manages and whether it can reach them.",
  query: async (_: undefined, ctx: CoolifyContext) => ({
    servers: (await ctx.client.servers()).map((item) => ({
      ...item,
      state: serverState(item),
    })),
  }),
});

export const applications = defineResource({
  id: "applications",
  description: "Applications with their status and address.",
  query: async (_: undefined, ctx: CoolifyContext) => ({
    applications: await ctx.client.applications(),
  }),
});

export const services = defineResource({
  id: "services",
  description: "Services (compose stacks) with their status.",
  query: async (_: undefined, ctx: CoolifyContext) => ({
    services: await ctx.client.services(),
  }),
});

export const databases = defineResource({
  id: "databases",
  description: "Databases with their type and status.",
  query: async (_: undefined, ctx: CoolifyContext) => ({
    databases: await ctx.client.databases(),
  }),
});

export const deployments = defineResource({
  id: "deployments",
  description: "Deployments that are queued or running now.",
  query: async (_: undefined, ctx: CoolifyContext) => ({
    deployments: await ctx.client.deployments(),
  }),
  refresh: poll("15s"),
});
