import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import type { DoctorConfig } from "./config.js";
import { DoctorOutputError, runDoctor } from "./doctor.js";
import { findProject, listProjects, resolveProject } from "./projects.js";
import { createScan, failScan, finishScan, startScan } from "./scans.js";
import { claimDue } from "./schedules.js";

export const SCAN_JOB = "scan";

export const scanInputSchema = z.object({
  scanId: z.string(),
  projectId: z.string(),
});

type StartContext = Pick<
  PluginContext<DoctorConfig>,
  "storage" | "jobs" | "services"
>;

/** Records the scan first, so it shows as queued as soon as this returns. */
export async function startScanJob(
  context: StartContext,
  config: DoctorConfig,
  projectId: string,
): Promise<string> {
  const project = findProject(config, context.storage, projectId);
  const resolved = await resolveProject(project, context.services);
  if ("unavailable" in resolved)
    throw new PluginRequestError(resolved.unavailable, 422);
  const scanId = createScan(context.storage, project.id);
  try {
    await context.jobs.enqueue(SCAN_JOB, { scanId, projectId: project.id });
  } catch (error) {
    failScan(context.storage, scanId, "DSUI could not queue this scan");
    throw error;
  }
  return scanId;
}

export async function executeScan(options: {
  config: DoctorConfig;
  context: Pick<PluginContext<DoctorConfig>, "storage" | "services">;
  scanId: string;
  projectId: string;
  signal?: AbortSignal;
}): Promise<void> {
  const { config, context, scanId, projectId } = options;
  if (!startScan(context.storage, scanId)) return;
  try {
    const project = findProject(config, context.storage, projectId);
    const resolved = await resolveProject(project, context.services);
    if ("unavailable" in resolved) {
      failScan(context.storage, scanId, resolved.unavailable);
      return;
    }
    const { report, raw } = await runDoctor({
      config,
      root: resolved.root,
      signal: options.signal,
    });
    finishScan(context.storage, scanId, report, raw);
  } catch (error) {
    failScan(
      context.storage,
      scanId,
      error instanceof DoctorOutputError
        ? error.message
        : "The scan could not finish",
    );
    if (!(error instanceof DoctorOutputError)) throw error;
  }
}

/** Starts the scan of every project whose schedule is due. */
export async function runSchedules(
  context: StartContext,
  config: DoctorConfig,
  warn: (message: string) => void,
): Promise<void> {
  const due = claimDue(
    context.storage,
    new Set(listProjects(config, context.storage).map((project) => project.id)),
  );
  for (const projectId of due) {
    try {
      await startScanJob(context, config, projectId);
    } catch (error) {
      // A scan that is still running already covers this run.
      if (!(error instanceof PluginRequestError) || error.status !== 409)
        warn(`Could not queue the scheduled scan of "${projectId}"`);
    }
  }
}
