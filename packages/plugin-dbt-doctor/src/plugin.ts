import {
  defineAction,
  defineJob,
  definePlugin,
} from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import { configSchema } from "./config.js";
import { SCHEDULE_MINUTES, scheduleSchema } from "./contract.js";
import {
  executeScan,
  runSchedules,
  SCAN_JOB,
  scanInputSchema,
  startScanJob,
} from "./jobs.js";
import { iconUrl } from "./logo.js";
import { projectPage, projectsPage } from "./pages.js";
import {
  addProjectByPath,
  addProjectFromService,
  findProject,
  removeProject,
} from "./projects.js";
import {
  type DoctorContext,
  detectedResource,
  overviewResource,
  projectIdSchema,
  projectSettingsResource,
  projectsResource,
  scanResource,
  scansResource,
} from "./resources.js";
import { interruptScans } from "./scans.js";
import { saveSchedule } from "./schedules.js";

export function createDbtDoctorPlugin() {
  return definePlugin({
    metadata: {
      id: "dbt-doctor",
      name: "dbt Doctor",
      version: "0.1.0",
      apiVersion: 1,
      iconUrl,
    },
    configSchema,
    // A scan cut off by a restart would otherwise block its project forever.
    start: (context: DoctorContext) =>
      interruptScans(
        context.storage,
        "DSUI restarted before this scan finished",
      ),
    setup(registry, config) {
      for (const resource of [
        projectsResource,
        overviewResource,
        scanResource,
        scansResource,
        detectedResource,
        projectSettingsResource,
      ])
        registry.resource(resource);

      // Actions are open to the AI agent and other plugins. A scan only reads
      // the project, so it is safe to offer.
      registry.action(
        defineAction({
          id: "scan",
          input: z.object({
            projectId: projectIdSchema.describe(
              "Starts a read-only scan of this project; then query the `scan` resource until the newest scan is finished",
            ),
          }),
          permission: "execute",
          run: async ({ projectId }, context: DoctorContext) => ({
            scanId: await startScanJob(context, context.config, projectId),
          }),
        }),
      );

      // The page starts scans through a procedure; the action above serves
      // the AI agent and other plugins.
      registry.procedure({
        id: "scan",
        permission: "manage",
        input: z.object({ projectId: projectIdSchema }),
        output: z.object({ scanId: z.string() }),
        handler: async (context: DoctorContext, { projectId }) => ({
          scanId: await startScanJob(context, context.config, projectId),
        }),
      });

      // A procedure, not an action: only a person decides what runs unattended.
      registry.procedure({
        id: "set-schedule",
        permission: "manage",
        input: z.object({
          projectId: projectIdSchema,
          intervalMinutes: z
            .number()
            .refine((value) =>
              SCHEDULE_MINUTES.some((allowed) => allowed === value),
            ),
        }),
        output: scheduleSchema,
        handler: (context: DoctorContext, { projectId, intervalMinutes }) =>
          saveSchedule(
            context.storage,
            findProject(context.config, context.storage, projectId).id,
            intervalMinutes,
          ),
      });

      // Only a person decides what DSUI may read.
      registry.procedure({
        id: "add-project",
        permission: "manage",
        input: z.union([
          z.object({
            name: z.string().trim().min(1).max(80),
            path: z.string().min(1).max(1000),
          }),
          z.object({ serviceId: z.string().min(1).max(200) }),
        ]),
        output: z.object({ id: z.string() }),
        handler: (context: DoctorContext, input) =>
          "serviceId" in input
            ? addProjectFromService(
                context.config,
                context.storage,
                context.services,
                input.serviceId,
              )
            : addProjectByPath(context.config, context.storage, input),
      });
      registry.procedure({
        id: "remove-project",
        permission: "manage",
        input: z.object({ projectId: projectIdSchema }),
        output: z.object({ removed: z.boolean() }),
        handler: (context: DoctorContext, { projectId }) => {
          removeProject(context.config, context.storage, projectId);
          return { removed: true };
        },
      });

      registry.job(
        defineJob({
          id: "scheduler",
          intervalMs: 60_000,
          concurrency: "singleton",
          timeoutMs: 30_000,
          run: ({ context }) =>
            runSchedules(context, config, context.logger.warn),
        }),
      );
      registry.job(
        defineJob({
          id: SCAN_JOB,
          inputSchema: scanInputSchema,
          concurrency: "per-key",
          timeoutMs: config.commandTimeoutMs + 30_000,
          retry: { maxAttempts: 1 },
          run: async ({ input, context }) => {
            const { scanId, projectId } = scanInputSchema.parse(input);
            try {
              await executeScan({
                config,
                context,
                scanId,
                projectId,
                signal: context.signal,
              });
            } catch (error) {
              interruptScans(
                context.storage,
                "The scan stopped before it finished",
                scanId,
              );
              throw error;
            }
          },
        }),
      );

      registry.page(projectsPage, {
        id: "projects",
        title: "dbt Doctor",
        ownHeading: true,
      });
      registry.page(projectPage, {
        id: "project",
        title: "dbt Doctor project",
        ownHeading: true,
      });
      registry.navigation({
        id: "dbt-doctor-projects",
        area: "primary",
        label: "dbt Doctor",
        pageId: "projects",
        order: 81,
      });
    },
  });
}

export default createDbtDoctorPlugin();
