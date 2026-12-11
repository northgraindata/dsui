/*
 * Dagster+ bills credits: one for each op executed or asset materialized.
 * The run history this adapter already reads says how many that was, so the
 * result is an estimate of the bill rather than the bill itself.
 */
import {
  type CostRecord,
  type CostUsage,
  type CostWorkload,
  z,
} from "@northgraindata/dsui-adapter-sdk";

/* Starter plan, https://dagster.io/pricing. Solo is $0.040, Pro is quoted. */
const CREDIT_PRICE = 0.035;
const DAY_MS = 86_400_000;

export const runUsageSchema = z.object({
  runId: z.string(),
  jobName: z.string(),
  startTime: z.number().nullable(),
  repositoryOrigin: z.object({ repositoryLocationName: z.string() }).nullable(),
  stepStats: z.array(z.object({ startTime: z.number().nullable() })),
  assetMaterializations: z.array(z.object({ timestamp: z.string() })),
});
export type DagsterRunUsage = z.output<typeof runUsageSchema>;

export interface CostRange {
  from: string;
  to: string;
}

/** Seconds since the epoch, covering both days of the range in UTC. */
export const rangeSeconds = ({ from, to }: CostRange) => ({
  after: Date.parse(`${from}T00:00:00Z`) / 1_000,
  before: (Date.parse(`${to}T00:00:00Z`) + DAY_MS) / 1_000,
});

/* A step that materializes one asset costs one credit, not two. */
const creditsOf = (run: DagsterRunUsage) =>
  Math.max(
    run.stepStats.filter((step) => step.startTime !== null).length,
    run.assetMaterializations.length,
  );

function billedRuns(runs: readonly DagsterRunUsage[], range: CostRange) {
  return runs.flatMap((run) => {
    if (run.startTime === null) return [];
    const day = new Date(run.startTime * 1_000).toISOString().slice(0, 10);
    const credits = creditsOf(run);
    if (day < range.from || day > range.to || !credits) return [];
    const location =
      run.repositoryOrigin?.repositoryLocationName ?? "Unknown code location";
    return [{ day, location, job: run.jobName, credits }];
  });
}

export function usageFromRuns(
  runs: readonly DagsterRunUsage[],
  range: CostRange,
): CostUsage {
  const records = new Map<string, CostRecord & { quantity: number }>();
  for (const run of billedRuns(runs, range)) {
    const key = `${run.day}\0${run.location}`;
    const record = records.get(key) ?? {
      day: run.day,
      resource: run.location,
      category: "orchestration",
      unit: "dagster-credit",
      quantity: 0,
    };
    record.quantity += run.credits;
    records.set(key, record);
  }
  return {
    status: "ok",
    units: [
      { id: "dagster-credit", label: "credits", listPrice: CREDIT_PRICE },
    ],
    records: [...records.values()],
  };
}

export function workloadsFromRuns(
  runs: readonly DagsterRunUsage[],
  range: CostRange,
  limit: number,
): CostWorkload[] {
  const billed = billedRuns(runs, range);
  const total = new Map<string, number>();
  const jobs = new Map<
    string,
    { location: string; job: string; credits: number; runs: number }
  >();
  for (const run of billed) {
    total.set(run.location, (total.get(run.location) ?? 0) + run.credits);
    const id = `${run.location}/${run.job}`;
    const job = jobs.get(id) ?? {
      location: run.location,
      job: run.job,
      credits: 0,
      runs: 0,
    };
    job.credits += run.credits;
    job.runs += 1;
    jobs.set(id, job);
  }
  return [...jobs]
    .sort(([, a], [, b]) => b.credits - a.credits)
    .slice(0, limit)
    .map(([id, job]) => ({
      id,
      name: job.job,
      resource: job.location,
      share: job.credits / (total.get(job.location) ?? job.credits),
      runs: job.runs,
    }));
}
