import {
  defineResource,
  type PluginContext,
  poll,
} from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import type { DoctorConfig } from "./config.js";
import type { DetectedService, ProjectOverview } from "./contract.js";
import { findProject, listProjects, resolveProject } from "./projects.js";
import { listScans, readScan, trendOf } from "./scans.js";
import { readSchedules } from "./schedules.js";
import { detectDbtServices } from "./services.js";

export type DoctorContext = PluginContext<DoctorConfig>;

export const projectIdSchema = z
  .string()
  .describe("A project id returned by the dbt-doctor `projects` resource");

export { findProject } from "./projects.js";

const REFRESH = poll("3s");

/** Host paths stay out: callers only need ids to name a project. */
export const projectsResource = defineResource({
  id: "projects",
  query: (_input, context: DoctorContext) =>
    listProjects(context.config, context.storage).map(({ id, name }) => ({
      id,
      name,
    })),
});

/** Every project with its newest scan and score trend. Pages use it. */
export const overviewResource = defineResource({
  id: "overview",
  refresh: REFRESH,
  query: async (_input, context: DoctorContext): Promise<ProjectOverview[]> => {
    const services = await detectedNames(context);
    const schedules = readSchedules(context.storage);
    return Promise.all(
      listProjects(context.config, context.storage).map(async (project) => {
        const resolved = await resolveProject(project, context.services);
        return {
          id: project.id,
          name: project.name,
          source: project.source,
          serviceName: project.serviceId
            ? (services.get(project.serviceId)?.name ?? null)
            : null,
          serviceIcon: project.serviceId
            ? (services.get(project.serviceId)?.iconUrl ?? null)
            : null,
          schedule: schedules.get(project.id) ?? {
            intervalMinutes: 0,
            nextRunAt: null,
          },
          removable: project.removable,
          unavailable: "unavailable" in resolved ? resolved.unavailable : null,
          lastScan: listScans(context.storage, project.id, 1)[0] ?? null,
          trend: trendOf(context.storage, project.id),
        };
      }),
    );
  },
});

async function detectedNames(context: DoctorContext) {
  try {
    return new Map(
      (await detectDbtServices(context.services)).map((item) => [
        item.serviceId,
        { name: item.name, iconUrl: item.iconUrl },
      ]),
    );
  } catch {
    return new Map<string, { name: string; iconUrl: string | null }>();
  }
}

const detailInput = z.object({ projectId: projectIdSchema });

/** The newest finished scan, or the one named, with its findings. */
export const scanResource = defineResource({
  id: "scan",
  input: detailInput.extend({
    scanId: z
      .string()
      .optional()
      .describe("A scan id from `scans`. Omit for the newest finished scan."),
  }),
  refresh: REFRESH,
  query: ({ projectId, scanId }, context: DoctorContext) => {
    findProject(context.config, context.storage, projectId);
    return readScan(context.storage, projectId, scanId);
  },
});

export const scansResource = defineResource({
  id: "scans",
  input: detailInput.extend({
    limit: z.number().int().min(1).max(60).default(30),
  }),
  refresh: REFRESH,
  query: ({ projectId, limit }, context: DoctorContext) => {
    findProject(context.config, context.storage, projectId);
    return listScans(context.storage, projectId, limit);
  },
});

/** The dbt connections DSUI has, and whether a scan can use each. */
export const detectedResource = defineResource({
  id: "detected",
  refresh: poll("10s"),
  query: async (_input, context: DoctorContext): Promise<DetectedService[]> => {
    const linked = new Map(
      listProjects(context.config, context.storage)
        .filter((project) => project.serviceId)
        .map((project) => [project.serviceId, project.id]),
    );
    return (await detectDbtServices(context.services)).map((service) => ({
      serviceId: service.serviceId,
      name: service.name,
      method: service.method,
      usable: service.path !== null,
      iconUrl: service.iconUrl,
      reason: service.reason,
      linkedProjectId: linked.get(service.serviceId) ?? null,
    }));
  },
});

export const projectSettingsResource = defineResource({
  id: "project-settings",
  query: (_input, context: DoctorContext) => ({
    canAddByPath: context.config.allowedRoots.length > 0,
    offline: context.config.offline,
  }),
});
