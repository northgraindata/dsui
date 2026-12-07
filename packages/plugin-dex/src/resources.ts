import {
  defineResource,
  type PluginContext,
  poll,
} from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import type { DexConfig } from "./config.js";
import type { DetectedService, ProjectOverview } from "./contract.js";
import {
  connectorOf,
  coverageOf,
  dexIncidentsOf,
  driftAxes,
  incidentsOf,
  metricDetail,
  spendOf,
  tableDetail,
} from "./insights.js";
import {
  findProject,
  listProjects,
  refreshLinkedProjects,
} from "./projects.js";
import { readResult } from "./results.js";
import { listRuns, readRun, recentRuns } from "./runs.js";
import {
  listSchedules,
  nextScheduledRun,
  readSchedule,
  scheduleTimeZone,
} from "./schedules.js";
import { type DbtService, detectDbtServices } from "./services.js";
import { dexSkills, skillsEnabled } from "./skills.js";
import { viewKindSchema } from "./views.js";

export type DexContext = PluginContext<DexConfig>;

export const projectIdSchema = z
  .string()
  .describe("A project id returned by the dex `projects` resource");

export { findProject } from "./projects.js";

/** Host paths stay out: callers only need ids to name a project. */
export const projectsResource = defineResource({
  id: "projects",
  query: (_input, context: DexContext) =>
    listProjects(context.config, context.storage).map(({ id, name }) => ({
      id,
      name,
    })),
});

const viewInput = z.object({
  projectId: projectIdSchema,
  view: viewKindSchema.describe(
    "inventory: warehouse tables; diagram: Mermaid ER diagram; semantic: metrics; plans: proposed dbt changes",
  ),
});

/** One cached view, paged so a large warehouse fits an agent's context. */
export const viewResource = defineResource({
  id: "view",
  input: viewInput.extend({
    offset: z.number().int().min(0).default(0).describe("First row to return"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(50)
      .describe("Most rows to return"),
  }),
  query: ({ projectId, view, offset, limit }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    const result = readResult(context.storage, projectId, view);
    if (result.content?.format !== "rows") return result;
    const { rows } = result.content;
    return {
      ...result,
      content: { format: "rows", rows: rows.slice(offset, offset + limit) },
      totalRows: rows.length,
    };
  },
});

const REFRESH = poll("5s");

/** Every cached row of one view. Pages use it: tables only accept arrays. */
export const rowsResource = defineResource({
  id: "view-rows",
  input: viewInput,
  refresh: REFRESH,
  query: ({ projectId, view }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    const { content } = readResult(context.storage, projectId, view);
    return content?.format === "rows" ? content.rows : [];
  },
});

export const statusResource = defineResource({
  id: "view-status",
  input: viewInput,
  refresh: REFRESH,
  query: ({ projectId, view }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    const result = readResult(context.storage, projectId, view);
    return [
      {
        status: result.state,
        message: result.message,
        checked: result.checkedAt ?? "",
        dataFrom: result.contentAt ?? "",
      },
    ];
  },
});

export const diagramResource = defineResource({
  id: "diagram",
  input: z.object({ projectId: projectIdSchema }),
  refresh: REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    const { content } = readResult(context.storage, projectId, "diagram");
    return {
      mermaid:
        content?.format === "mermaid"
          ? content.mermaid
          : "No diagram yet. Run `dex explore map` in the project, then refresh.",
    };
  },
});

const CHECK_REFRESH = poll("3s");

export const overviewResource = defineResource({
  id: "overview",
  refresh: CHECK_REFRESH,
  query: async (_input, context: DexContext): Promise<ProjectOverview[]> => {
    await refreshLinkedProjects(context.storage, context.services);
    const services = await detectedServices(context);
    return Promise.all(
      listProjects(context.config, context.storage).map(
        async ({ id, name, path, removable, serviceId }) => ({
          id,
          name,
          removable,
          serviceName: serviceId
            ? (services.get(serviceId)?.name ?? null)
            : null,
          serviceIcon: serviceId
            ? (services.get(serviceId)?.iconUrl ?? null)
            : null,
          unavailable: path
            ? null
            : "Its dbt connection is no longer a Dex project on this host",
          connector: path ? await connectorOf(path) : null,
          ...recentRuns(context.storage, id),
          schedule: readSchedule(context.storage, id),
          nextRunAt: nextScheduledRun(context.storage, id),
        }),
      ),
    );
  },
});

async function detectedServices(context: DexContext) {
  try {
    return new Map(
      (await detectDbtServices(context.services)).map((item) => [
        item.serviceId,
        item,
      ]),
    );
  } catch {
    return new Map<string, DbtService>();
  }
}

/** The dbt connections DSUI has, and whether Dex can use each. */
export const detectedResource = defineResource({
  id: "detected",
  refresh: poll("10s"),
  query: async (_input, context: DexContext): Promise<DetectedService[]> => {
    const linked = new Map(
      listProjects(context.config, context.storage)
        .filter((project) => project.serviceId)
        .map((project) => [project.serviceId, project.id]),
    );
    return (await detectDbtServices(context.services)).map((service) => ({
      serviceId: service.serviceId,
      name: service.name,
      iconUrl: service.iconUrl,
      method: service.method,
      usable: service.path !== null,
      reason: service.reason,
      linkedProjectId: linked.get(service.serviceId) ?? null,
    }));
  },
});

/** One check run with its findings, paged so it fits an agent's context. */
export const runResource = defineResource({
  id: "run",
  input: z.object({
    projectId: projectIdSchema,
    runId: z
      .string()
      .optional()
      .describe("A run id from `runs`; omit for the latest run"),
    offset: z.number().int().min(0).default(0).describe("First finding"),
    limit: z
      .number()
      .int()
      .min(1)
      .max(500)
      .default(30)
      .describe("Most findings to return, worst first"),
  }),
  refresh: CHECK_REFRESH,
  query: ({ projectId, runId, offset, limit }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    const run = readRun(context.storage, projectId, runId);
    return {
      run: run && {
        ...run,
        findings: run.findings.slice(offset, offset + limit),
      },
      storedFindings: run?.findings.length ?? 0,
    };
  },
});

export const runsResource = defineResource({
  id: "runs",
  input: z.object({
    projectId: projectIdSchema,
    limit: z
      .number()
      .int()
      .min(1)
      .max(100)
      .default(20)
      .describe("Most runs to return, newest first"),
  }),
  refresh: CHECK_REFRESH,
  query: ({ projectId, limit }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return listRuns(context.storage, projectId, limit);
  },
});

export const schedulesResource = defineResource({
  id: "schedules",
  input: z.object({ projectId: projectIdSchema }),
  refresh: CHECK_REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return {
      timeZone: scheduleTimeZone(context),
      rules: listSchedules(context.storage, projectId),
    };
  },
});

/** What the AI chat may read: the guides, once someone has turned them on. */
export const agentSkillsResource = defineResource({
  id: "agent-skills",
  query: (_input, context: DexContext) => ({
    skills: skillsEnabled(context.storage) ? dexSkills : [],
  }),
});

/** For the page's switch: the setting, and whether there is a chat to use it. */
export const skillsStatusResource = defineResource({
  id: "skills-status",
  query: async (_input, context: DexContext) => ({
    enabled: skillsEnabled(context.storage),
    chat: (await context.plugins.get("ai-agent")) ? "available" : "missing",
  }),
});

/** For the page: whether people may add projects, and where. */
export const projectSettingsResource = defineResource({
  id: "project-settings",
  query: (_input, context: DexContext) => ({
    canAdd: context.config.allowedRoots.length > 0,
    roots: context.config.allowedRoots,
  }),
});

const detailInput = z.object({ projectId: projectIdSchema });

/** What the last map knew about one table or view, for its page. */
export const tableResource = defineResource({
  id: "table",
  input: detailInput.extend({
    identifier: z
      .string()
      .describe("A table or view identifier from the `view-rows` inventory"),
  }),
  refresh: REFRESH,
  query: ({ projectId, identifier }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return tableDetail(context.storage, projectId, identifier);
  },
});

/** Drift per axis (schema, volume, grain, semantic) from the last check. */
export const driftResource = defineResource({
  id: "drift",
  input: detailInput,
  refresh: CHECK_REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return driftAxes(context.storage, projectId);
  },
});

/** Stretches of failing checks, each from its first failure to the next pass. */
export const incidentsResource = defineResource({
  id: "incidents",
  input: detailInput,
  refresh: CHECK_REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return incidentsOf(context.storage, projectId);
  },
});

/** Settled warehouse spend by command, from Dex's own ledger. */
export const spendResource = defineResource({
  id: "spend",
  input: detailInput,
  refresh: REFRESH,
  query: ({ projectId }, context: DexContext) =>
    spendOf(findProject(context.config, context.storage, projectId).path),
});

/** Test coverage of the project's models, from the last `maintain coverage`. */
export const coverageResource = defineResource({
  id: "coverage",
  input: detailInput,
  refresh: REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return coverageOf(context.storage, projectId);
  },
});

/** One metric with its inputs, for its page. */
export const metricResource = defineResource({
  id: "metric",
  input: detailInput.extend({
    name: z
      .string()
      .describe("A metric name from the `view-rows` semantic list"),
  }),
  refresh: REFRESH,
  query: ({ projectId, name }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return metricDetail(context.storage, projectId, name);
  },
});

/** Incidents Dex found in dbt results and Elementary. */
export const dexIncidentsResource = defineResource({
  id: "dex-incidents",
  input: detailInput,
  refresh: REFRESH,
  query: ({ projectId }, context: DexContext) => {
    findProject(context.config, context.storage, projectId);
    return dexIncidentsOf(context.storage, projectId);
  },
});
