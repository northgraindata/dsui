import {
  defineResource,
  type FailureCard,
  type FailureCardsData,
  type HeaderFact,
  type HourlyBarsData,
  poll,
  type SummaryData,
} from "@northgraindata/dsui-adapter-sdk";
import type { DagsterContext, DagsterRun } from "../context.js";
import { assetStatus } from "../resources.js";

const DAY_SECONDS = 86_400;
const ACTIVE = new Set(["STARTED", "STARTING", "QUEUED", "NOT_STARTED"]);

const isActive = (run: DagsterRun) => ACTIVE.has(run.status);

function runDuration(run: DagsterRun): string {
  if (run.startTime === null) return "—";
  const sec = Math.max(
    0,
    Math.round((run.endTime ?? Date.now() / 1000) - run.startTime),
  );
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return min < 60
    ? `${min}m ${sec % 60}s`
    : `${Math.floor(min / 60)}h ${min % 60}m`;
}

function runTone(status: string): string {
  if (status === "SUCCESS") return "healthy";
  if (status === "FAILURE" || status === "CANCELED") return "unavailable";
  if (status === "QUEUED") return "queued";
  return "info";
}

function runLabel(status: string): string {
  switch (status) {
    case "STARTED":
      return "Running";
    case "STARTING":
      return "Starting";
    case "QUEUED":
      return "Queued";
    case "SUCCESS":
      return "Success";
    case "FAILURE":
      return "Failure";
    case "CANCELED":
      return "Canceled";
    default:
      return status;
  }
}

export const failingRunsCount = defineResource({
  id: "failing-runs-count",
  query: async (_, ctx: DagsterContext) => {
    const runs = await ctx.client.listRuns();
    const cutoff = Date.now() / 1000 - DAY_SECONDS;
    const failedJobs = new Set(
      runs
        .filter((r) => r.status === "FAILURE" && (r.startTime ?? 0) >= cutoff)
        .map((r) => r.jobName),
    );
    return failedJobs.size;
  },
  refresh: poll("10s"),
});

export const failingAutomationCount = defineResource({
  id: "failing-automation-count",
  query: async (_, ctx: DagsterContext) => {
    const [schedules, sensors] = await Promise.all([
      ctx.client.listSchedules(),
      ctx.client.listSensors(),
    ]);
    return [...schedules, ...sensors].filter(
      (item) =>
        item.status === "RUNNING" && item.lastTick?.status === "FAILURE",
    ).length;
  },
  refresh: poll("15s"),
});

export const brokenLocationsCount = defineResource({
  id: "broken-locations-count",
  query: async (_, ctx: DagsterContext) => {
    const locations = await (ctx.client.listCodeLocations?.() ??
      Promise.resolve([]));
    return locations.filter(
      (loc) => loc.loadStatus !== "LOADED" || Boolean(loc.error),
    ).length;
  },
  refresh: poll("15s"),
});

export const homeHealth = defineResource({
  id: "home-health",
  query: async (_, ctx: DagsterContext) => {
    const [daemons, locations] = await Promise.all([
      ctx.client.listDaemons?.() ?? Promise.resolve([]),
      ctx.client.listCodeLocations?.() ?? Promise.resolve([]),
    ]);
    const loaded = locations.filter(
      (loc) => loc.loadStatus === "LOADED" && !loc.error,
    ).length;
    const facts: HeaderFact[] = [
      ...daemons.slice(0, 4).map((d) => ({
        kind: "health" as const,
        label: d.daemonType.toLowerCase(),
        tone: d.healthy ? "healthy" : "unavailable",
        path: "/deployment?tab=Daemons",
      })),
      ...(locations.length
        ? [
            {
              kind: "health" as const,
              label: `Code locations ${loaded} of ${locations.length}`,
              tone: loaded === locations.length ? "healthy" : "unavailable",
              path: "/deployment",
            },
          ]
        : []),
    ];
    return [{ facts }];
  },
  refresh: poll("10s"),
});

export const homeFailures = defineResource({
  id: "home-failures",
  query: async (_, ctx: DagsterContext): Promise<FailureCardsData> => {
    const runs = await ctx.client.listRuns();
    const cutoff = Date.now() / 1000 - DAY_SECONDS;
    const latestByJob = new Map<string, DagsterRun>();
    for (const run of runs) {
      if (isActive(run)) continue;
      if (!latestByJob.has(run.jobName)) latestByJob.set(run.jobName, run);
    }
    const failing = [...latestByJob.values()].filter(
      (run) => run.status === "FAILURE" && (run.startTime ?? 0) >= cutoff,
    );

    const items: FailureCard[] = await Promise.all(
      failing.slice(0, 4).map(async (run) => {
        const own = runs.filter((r) => r.jobName === run.jobName);
        const finished = own.filter((r) => !isActive(r));
        let streak = 0;
        while (finished[streak]?.status === "FAILURE") streak += 1;
        const events = await ctx.client.getRunLogs(run.runId).catch(() => []);
        const errorEvent = [...events]
          .reverse()
          .find((e) => e.level === "ERROR" || e.level === "CRITICAL");
        return {
          id: run.runId,
          title: run.jobName,
          streak,
          cause: errorEvent?.message || `Run ${run.runId.slice(0, 8)} failed`,
          detail: errorEvent?.stepKey
            ? `step ${errorEvent.stepKey}`
            : `run ${run.runId.slice(0, 8)}`,
          at: run.startTime
            ? new Date(run.startTime * 1000).toISOString()
            : undefined,
          path: `/runs/${encodeURIComponent(run.runId)}`,
          log: events
            .filter(
              (e) =>
                !errorEvent?.stepKey ||
                e.stepKey === errorEvent.stepKey ||
                e.level === "ERROR",
            )
            .slice(-30)
            .map((e) => `${e.timestamp}  ${e.level}  ${e.message}`.trim()),
          history: own
            .slice(0, 14)
            .reverse()
            .map((r) => ({
              label: runLabel(r.status),
              tone: runTone(r.status),
              startedAt: r.startTime
                ? new Date(r.startTime * 1000).toISOString()
                : "",
              durationMs:
                r.startTime !== null && r.endTime !== null
                  ? Math.max(0, (r.endTime - r.startTime) * 1000)
                  : 0,
            })),
          record: { runId: run.runId },
        };
      }),
    );

    return {
      title: `Failing now · ${failing.length}`,
      total: failing.length,
      items,
      all:
        failing.length > items.length
          ? {
              label: `Show all ${failing.length} failing jobs`,
              path: "/runs?state=failed",
            }
          : undefined,
      calm: {
        title: "Nothing is failing",
        text: "All code locations are loaded. No job's latest run failed, and every asset check passed.",
        action: { label: "See past runs", path: "/runs" },
      },
    };
  },
  refresh: poll("5s"),
});

export const homeHours = defineResource({
  id: "home-hours",
  query: async (_, ctx: DagsterContext): Promise<HourlyBarsData> => {
    const runs = await ctx.client.listRuns();
    const nowSec = Math.floor(Date.now() / 1000);
    const hours = Array.from({ length: 24 }, (_, idx) => {
      const hourStart = nowSec - (23 - idx) * 3600;
      return {
        at: new Date(hourStart * 1000).toISOString(),
        succeeded: 0,
        failed: 0,
      };
    });
    for (const run of runs) {
      const t = run.startTime ?? 0;
      const ageHours = Math.floor((nowSec - t) / 3600);
      if (ageHours < 0 || ageHours >= 24) continue;
      const bucket = hours[23 - ageHours];
      if (!bucket) continue;
      if (run.status === "SUCCESS") bucket.succeeded += 1;
      else if (run.status === "FAILURE" || run.status === "CANCELED")
        bucket.failed += 1;
    }
    return { hours };
  },
  refresh: poll("2s"),
});

export const homeTimeline = defineResource({
  id: "home-timeline",
  query: async (_, ctx: DagsterContext) => {
    const [runs, schedules, jobs] = await Promise.all([
      ctx.client.listRuns(),
      ctx.client.listSchedules(),
      ctx.client.listJobs(),
    ]);
    const cutoff = Date.now() / 1000 - DAY_SECONDS;
    const recent = runs.filter(
      (r) => r.startTime !== null && r.startTime >= cutoff,
    );
    const jobMap = new Map(jobs.map((j) => [j.name, j]));
    return {
      total24h: recent.length,
      failed24h: recent.filter((r) => r.status === "FAILURE").length,
      runs: recent.map((r) => {
        const job = jobMap.get(r.jobName);
        return {
          id: r.runId,
          job: r.jobName,
          status: r.status,
          tone: runTone(r.status),
          label: runLabel(r.status),
          startMs: (r.startTime ?? 0) * 1000,
          endMs: r.endTime ? r.endTime * 1000 : null,
          jobPath: job
            ? `/jobs/${encodeURIComponent(job.repositoryLocationName)}/${encodeURIComponent(job.repositoryName)}/${encodeURIComponent(job.name)}`
            : undefined,
        };
      }),
      schedules: schedules
        .filter((s) => s.status === "RUNNING" && s.nextTick !== null)
        .map((s) => ({
          job: s.jobName,
          nextMs: (s.nextTick ?? 0) * 1000,
        })),
    };
  },
  refresh: poll("5s"),
});

export const homeRunning = defineResource({
  id: "home-running",
  query: async (_, ctx: DagsterContext): Promise<SummaryData> => {
    const runs = await ctx.client.listRuns();
    const active = runs.filter(isActive);
    return {
      count: active.length,
      empty: "No run is in progress.",
      items: active.slice(0, 7).map((run) => ({
        key: run.runId,
        title: run.jobName,
        pill: { label: runLabel(run.status), tone: runTone(run.status) },
        since:
          run.startTime !== null
            ? new Date(run.startTime * 1000).toISOString()
            : undefined,
        detail: run.startTime === null ? "Queued" : runDuration(run),
        path: `/runs/${encodeURIComponent(run.runId)}`,
      })),
    };
  },
  refresh: poll("2s"),
});

export const homeAssets = defineResource({
  id: "home-assets",
  query: async (_, ctx: DagsterContext): Promise<SummaryData> => {
    const catalog = await ctx.client.listAssets();
    const counts = {
      failed: 0,
      stale: 0,
      missing: 0,
      materializing: 0,
      materialized: 0,
    };
    for (const asset of catalog) {
      const s = assetStatus(asset).state;
      if (s in counts) counts[s as keyof typeof counts] += 1;
    }
    const total = Math.max(1, catalog.length);
    return {
      count: catalog.length,
      empty: "No assets defined.",
      items: [
        {
          key: "failed",
          title: "Failed",
          pill: { label: String(counts.failed), tone: "unavailable" },
          figure: { text: String(counts.failed), share: counts.failed / total },
          path: "/assets?state=failed",
        },
        {
          key: "stale",
          title: "Stale",
          pill: { label: String(counts.stale), tone: "warning" },
          figure: { text: String(counts.stale), share: counts.stale / total },
          path: "/assets?state=stale",
        },
        {
          key: "never",
          title: "Never materialized",
          pill: { label: String(counts.missing), tone: "muted" },
          figure: {
            text: String(counts.missing),
            share: counts.missing / total,
          },
          path: "/assets?state=never",
        },
        {
          key: "materializing",
          title: "Materializing",
          pill: { label: String(counts.materializing), tone: "info" },
          figure: {
            text: String(counts.materializing),
            share: counts.materializing / total,
          },
          path: "/assets?state=materializing",
        },
        {
          key: "fresh",
          title: "Materialized",
          pill: { label: String(counts.materialized), tone: "healthy" },
          figure: {
            text: String(counts.materialized),
            share: counts.materialized / total,
          },
          path: "/assets?state=fresh",
        },
      ],
    };
  },
  refresh: poll("10s"),
});

export const homePools = defineResource({
  id: "home-pools",
  query: async (_, ctx: DagsterContext): Promise<SummaryData> => {
    const pools = await (ctx.client.listConcurrencyLimits?.() ??
      Promise.resolve([]));
    return {
      empty: "No concurrency limits configured.",
      items: pools.map((p) => ({
        key: p.concurrencyKey,
        title: p.concurrencyKey,
        mono: true,
        detail: p.pendingStepCount
          ? `${p.pendingStepCount} waiting`
          : undefined,
        meter: { value: p.activeSlotCount, max: Math.max(1, p.slotCount) },
        path: "/deployment?tab=Concurrency",
      })),
    };
  },
  refresh: poll("5s"),
});
