import { defineResource, poll, z } from "@northgraindata/dsui-adapter-sdk";
import { browserUrl } from "../client.js";
import type { ShaperApp, ShaperContext } from "../context.js";
import {
  changedBy,
  dashboardPath,
  folderPaths,
  TASK_STATE,
  taskPath,
  taskState,
  VISIBILITY_LABEL,
} from "./lists.js";

const appPath = (app: ShaperApp) =>
  app.type === "task" ? taskPath(app.id) : dashboardPath(app.id);

const summary = (app: ShaperApp) => ({
  id: app.id,
  type: app.type,
  name: app.name,
  path: app.path,
  updatedAt: app.updatedAt,
  updatedBy: changedBy(app),
  navigation: [{ label: `Open ${app.name} in DSUI`, path: appPath(app) }],
});

async function appsOfType(ctx: ShaperContext, type: ShaperApp["type"]) {
  return (await ctx.client.listApps()).filter((app) => app.type === type);
}

export const dashboards = defineResource({
  id: "dashboards",
  description: "List the dashboards deployed on the Shaper server.",
  query: async (_input: undefined, ctx: ShaperContext) =>
    (await appsOfType(ctx, "dashboard")).map((app) => ({
      ...summary(app),
      visibility: app.visibility ?? "private",
    })),
});

export const tasks = defineResource({
  id: "tasks",
  description: "List scheduled tasks with their last and next run.",
  query: async (_input: undefined, ctx: ShaperContext) =>
    (await appsOfType(ctx, "task")).map((app) => ({
      ...summary(app),
      state: TASK_STATE[taskState(app)].label,
      lastRunAt: app.taskInfo?.lastRunAt ?? "",
      lastRunDurationMs: app.taskInfo?.lastRunDuration ?? null,
      nextRunAt: app.taskInfo?.nextRunAt ?? "",
    })),
});

/** One dashboard or task with its SQL, for its own page. */
export const app = defineResource({
  id: "app",
  description:
    "Read one dashboard or task by id, including its SQL source, folder and last update.",
  input: z.object({ id: z.string().min(1) }),
  query: async ({ id }, ctx: ShaperContext) => {
    const apps = await ctx.client.listApps();
    const found = apps.find(
      (candidate) => candidate.id === id && candidate.type !== "_folder",
    );
    if (!found) throw new Error(`Shaper app ${id} was not found`);
    const state = taskState(found);
    const visibility = found.visibility ?? "private";
    // Shaper's own pages, for what an API key may not do.
    const shaper = new URL(
      `${found.type === "task" ? "tasks" : "dashboards"}/${encodeURIComponent(id)}`,
      browserUrl(ctx.config),
    );
    return {
      ...summary(found),
      content: found.content ?? "",
      visibility,
      visibilityLabel: VISIBILITY_LABEL[visibility],
      shaperUrl: shaper.toString(),
      // Where Shaper serves a shared dashboard to a viewer without an account.
      sharedUrl:
        found.type === "dashboard" && visibility !== "private"
          ? new URL(
              `view/${encodeURIComponent(id)}`,
              browserUrl(ctx.config),
            ).toString()
          : "",
      task: {
        state,
        label: TASK_STATE[state].label,
        tone: TASK_STATE[state].tone,
        lastRunAt: found.taskInfo?.lastRunAt ?? "",
        lastRunDurationMs: found.taskInfo?.lastRunDuration ?? null,
        nextRunAt: found.taskInfo?.nextRunAt ?? "",
      },
    };
  },
  refresh: poll("30s"),
});

/** The folders that exist, offered when saving or moving. */
export const folders = defineResource({
  id: "folders",
  description: "The folders that hold dashboards and tasks.",
  query: async (_input: undefined, ctx: ShaperContext) =>
    folderPaths(await ctx.client.listApps()),
});
