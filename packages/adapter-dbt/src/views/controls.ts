/*
 * What may be done with one run. `dbt retry` and dbt Cloud's rerun both act on
 * the latest run, so retrying is offered only there.
 */
import type { Run } from "../data.js";
import { isBroken } from "../data.js";
import { commandLine } from "./command.js";
import type { View } from "./index.js";
import { isActive } from "./states.js";

export interface RunControl {
  label: string;
  primary: boolean;
  title: string;
  description: string;
  actionId: "execute" | "trigger-job" | "retry-job" | "cancel-run";
  input: Record<string, unknown>;
  line: string;
  started: string;
  finished?: string;
}

const REPEATABLE = new Set(["build", "run", "test", "compile"]);

export function runControls(
  view: View,
  id: string,
  method: "cloud" | "local" | "push",
): RunControl[] {
  const run: Run | undefined = view.runs.find((item) => item.id === id);
  // A pushed project runs in CI, which DSUI cannot start or stop.
  if (!run || method === "push") return [];
  const cloud = method === "cloud";
  const line = run.command ? commandLine(run) : `Run ${run.id}`;
  if (isActive(run))
    return cloud
      ? [
          {
            label: "Cancel run",
            primary: false,
            title: `Cancel run ${run.id}?`,
            description: "dbt Cloud stops the run. Models already built stay.",
            actionId: "cancel-run",
            input: { runId: run.id },
            line,
            started: "Cancelling the run",
          },
        ]
      : [];
  const controls: RunControl[] = [];
  const newest = view.runs.find(
    (item) => !cloud || item.jobId === run.jobId,
  )?.id;
  const failed = run.status === "error" || run.results.some(isBroken);
  if (failed && newest === run.id && (!cloud || run.jobId))
    controls.push({
      label: "Retry from failure",
      primary: true,
      title: "Run again from the point of failure?",
      description: cloud
        ? "dbt Cloud reruns the job from the failed step."
        : "Runs dbt retry, which runs what failed and what was skipped.",
      actionId: cloud ? "retry-job" : "execute",
      input: cloud ? { jobId: run.jobId } : { command: "retry" },
      line: cloud ? line : "dbt retry",
      started: "Run started",
      finished: cloud ? undefined : "Run finished",
    });
  const repeatable = REPEATABLE.has(run.command);
  if (cloud ? Boolean(run.jobId) : repeatable)
    controls.push({
      label: "Run again",
      primary: !controls.length,
      title: "Run this command again?",
      description: repeatable ? line : "dbt Cloud runs the job's own steps.",
      actionId: cloud ? "trigger-job" : "execute",
      input: cloud
        ? {
            jobId: run.jobId,
            ...(repeatable
              ? { stepsOverride: [commandLine({ ...run, target: "" })] }
              : {}),
          }
        : {
            command: run.command,
            ...(run.select ? { select: run.select } : {}),
            ...(run.target ? { target: run.target } : {}),
            fullRefresh: run.fullRefresh,
          },
      line,
      started: "Run started",
      finished: cloud ? undefined : "Run finished",
    });
  return controls;
}
