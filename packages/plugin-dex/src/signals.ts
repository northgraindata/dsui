import {
  type PluginContext,
  type PluginRegistry,
  type PluginSignalDefinition,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import type { DexConfig, DexProject } from "./config.js";
import { readRun } from "./runs.js";
import { clearSetting, readSetting, writeSetting } from "./settings.js";

type SignalType = NonNullable<PluginSignalDefinition["type"]>;
const SUMMARY_MAX = 300;

/**
 * An incident plugin follows these: a failing check opens one problem, and the
 * check that passes again closes it. Both carry the same `stateKey`.
 */
export const SIGNALS = {
  failed: { id: "check-failed", type: "error" },
  recovered: { id: "check-recovered", type: "success" },
} as const satisfies Record<string, { id: string; type: SignalType }>;

export const checkSignalSchema = z.object({
  projectId: z.string(),
  projectName: z.string(),
  runId: z.string(),
  /** Stable from the first failing check to the one that passes again. */
  stateKey: z.string(),
  problemCount: z.number(),
  /** One readable line, at most 300 characters. */
  summary: z.string().max(SUMMARY_MAX),
  /** The worst findings, so a responder sees what broke without opening Dex. */
  findings: z
    .array(
      z.object({
        severity: z.string(),
        identifier: z.string().optional(),
        detail: z.string(),
      }),
    )
    .max(5),
});
export type CheckSignal = z.output<typeof checkSignalSchema>;

export function registerSignals(registry: PluginRegistry<DexConfig>) {
  for (const { id, type } of Object.values(SIGNALS))
    registry.signal({ id, type, payload: checkSignalSchema });
}

const clip = (text: string) =>
  text.length <= SUMMARY_MAX ? text : `${text.slice(0, SUMMARY_MAX - 1)}…`;
const streakKey = (projectId: string) => `streak:${projectId}`;

function payloadFor(
  project: DexProject,
  run: NonNullable<ReturnType<typeof readRun>>,
  stateKey: string,
  failing: boolean,
) {
  const worst = run.findings.filter((item) => item.severity !== "low");
  return checkSignalSchema.parse({
    projectId: project.id,
    projectName: project.name,
    runId: run.id,
    stateKey,
    problemCount: run.problemCount,
    summary: clip(
      failing
        ? `${project.name}: ${run.message || "The check found problems"}`
        : `${project.name}: the check passes again`,
    ),
    findings: worst.slice(0, 5).map((item) => ({
      severity: item.severity,
      ...(item.identifier ? { identifier: item.identifier } : {}),
      detail: item.detail.slice(0, 200),
    })),
  });
}

type Announcer = Pick<
  PluginContext<DexConfig>,
  "storage" | "logger" | "events"
>;

/**
 * Tells followers what a finished check changed. Only a change is news: the
 * first failing check, and the first one that passes after it.
 */
export async function announceResult(
  context: Announcer,
  project: DexProject,
  runId: string,
): Promise<void> {
  try {
    const run = readRun(context.storage, project.id, runId);
    if (!run) return;
    const open = readSetting(context.storage, streakKey(project.id));
    const failing = run.status === "issues" || run.status === "incomplete";
    // A partial check says nothing about the rest, so it leaves things as they are.
    const news = failing ? !open : run.status === "valid" && Boolean(open);
    if (!news) return;
    const signal = failing ? SIGNALS.failed : SIGNALS.recovered;
    await context.events.emit(
      signal.id,
      payloadFor(project, run, failing ? runId : (open ?? runId), failing),
      undefined,
      signal.type,
    );
    if (failing) writeSetting(context.storage, streakKey(project.id), runId);
    else clearSetting(context.storage, streakKey(project.id));
  } catch (error) {
    context.logger.warn("Could not announce a Dex check result", {
      project: project.id,
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}
