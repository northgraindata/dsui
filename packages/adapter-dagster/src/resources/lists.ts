import {
  defineResource,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { kindStyle } from "../components/kinds.js";
import type { DagsterContext, DagsterRun } from "../context.js";
import { assetStatus } from "../resources.js";

const ACTIVE = new Set(["STARTED", "STARTING", "QUEUED", "NOT_STARTED"]);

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

function durationText(start: number | null, end: number | null): string {
  if (start === null) return "—";
  const sec = Math.max(0, Math.round((end ?? Date.now() / 1000) - start));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  return min < 60
    ? `${min}m ${sec % 60}s`
    : `${Math.floor(min / 60)}h ${min % 60}m`;
}

function toHistory(runs: readonly DagsterRun[]) {
  return runs
    .slice(0, 14)
    .reverse()
    .map((r) => ({
      id: r.runId,
      label: runLabel(r.status),
      tone: runTone(r.status),
      startedAt: r.startTime ? new Date(r.startTime * 1000).toISOString() : "",
      durationMs:
        r.startTime !== null && r.endTime !== null
          ? Math.max(0, (r.endTime - r.startTime) * 1000)
          : 0,
    }));
}

export const runsPage = defineResource({
  id: "runs-page",
  input: pageInput.extend({
    state: z.string().default(""),
    range: z.string().default("1d"),
  }),
  query: async (
    { limit, offset, search, state, range },
    ctx: DagsterContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listRuns();
    const days = range === "30d" ? 30 : range === "7d" ? 7 : 1;
    const cutoff = Date.now() / 1000 - days * 86_400;
    const needle = search.trim().toLowerCase();

    const matching = all.filter((run) => {
      if (run.startTime !== null && run.startTime < cutoff) return false;
      if (
        needle &&
        !`${run.jobName} ${run.runId}`.toLowerCase().includes(needle)
      )
        return false;
      return true;
    });

    const stateBucket = (s: string) => {
      if (s === "STARTED" || s === "STARTING") return "running";
      if (s === "FAILURE" || s === "CANCELED") return "failed";
      if (s === "QUEUED" || s === "NOT_STARTED") return "queued";
      if (s === "SUCCESS") return "success";
      return "other";
    };

    const filtered = matching.filter(
      (run) => !state || stateBucket(run.status) === state,
    );

    const counts: Record<string, number> = {
      running: 0,
      failed: 0,
      queued: 0,
      success: 0,
    };
    for (const run of matching) {
      const b = stateBucket(run.status);
      if (b in counts) counts[b] = (counts[b] ?? 0) + 1;
    }

    return {
      items: filtered.slice(offset, offset + limit).map((run) => {
        const active = ACTIVE.has(run.status);
        const startedAt = run.startTime
          ? new Date(run.startTime * 1000).toISOString()
          : null;
        return {
          runId: run.runId,
          shortId: run.runId.slice(0, 8),
          jobName: run.jobName,
          status: run.status,
          statusLabel: runLabel(run.status),
          statusTone: runTone(run.status),
          startedAt,
          duration:
            active && startedAt
              ? {
                  since: startedAt,
                  active: true,
                  label: durationText(run.startTime, run.endTime),
                }
              : durationText(run.startTime, run.endTime),
        };
      }),
      total: filtered.length,
      counts: { state: counts },
      supports: ["state", "range"],
    };
  },
  refresh: poll("3s"),
});

export const backfillsPage = defineResource({
  id: "backfills-page",
  input: pageInput.extend({ status: z.string().default("") }),
  query: async (
    { limit, offset, search, status },
    ctx: DagsterContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await (ctx.client.listBackfills?.() ?? Promise.resolve([]));
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((b) => {
      if (status && b.status !== status) return false;
      if (
        needle &&
        !`${b.id} ${b.assetSelection.join(" ")}`.toLowerCase().includes(needle)
      )
        return false;
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((b) => ({
        id: b.id,
        assets: b.assetSelection.join(", ") || "All partitions",
        partitions: b.numPartitions ?? "—",
        status: b.status,
        statusLabel:
          b.status === "COMPLETED"
            ? "Completed"
            : b.status === "CANCELED"
              ? "Canceled"
              : b.status === "FAILED"
                ? "Failed"
                : "Requested",
        statusTone:
          b.status === "COMPLETED"
            ? "healthy"
            : b.status === "FAILED" || b.status === "CANCELED"
              ? "unavailable"
              : "info",
        cancelable: b.numCancelable > 0 && b.status === "REQUESTED",
        createdAt: new Date(b.timestamp * 1000).toISOString(),
      })),
      total: filtered.length,
      choices: { status: [...new Set(all.map((b) => b.status))].sort() },
      supports: ["status"],
    };
  },
  refresh: poll("5s"),
});

export const assetsPage = defineResource({
  id: "assets-page",
  input: pageInput.extend({
    state: z.string().default(""),
    group: z.string().default(""),
    kind: z.string().default(""),
    location: z.string().default(""),
    owner: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, state, group, kind, location, owner },
    ctx: DagsterContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listAssets();
    const needle = search.trim().toLowerCase();

    const matching = all.filter((asset) => {
      if (needle && !asset.id.toLowerCase().includes(needle)) return false;
      if (group && asset.group !== group) return false;
      if (kind && !asset.kinds.includes(kind)) return false;
      if (location && asset.repositoryLocationName !== location) return false;
      if (owner && !asset.owners.includes(owner)) return false;
      return true;
    });

    const viewOf = (asset: (typeof all)[number]) => {
      const s = assetStatus(asset).state;
      return s === "missing" ? "never" : s === "materialized" ? "fresh" : s;
    };

    const filtered = matching
      .filter((asset) => {
        if (!state) return true;
        if (state === "checks")
          return asset.checks.some(
            (c) => c.status === "FAILED" || c.status === "EXECUTION_FAILED",
          );
        return viewOf(asset) === state;
      })
      .sort((a, b) => a.id.localeCompare(b.id));

    const counts: Record<string, number> = {
      failed: 0,
      checks: 0,
      stale: 0,
      never: 0,
      materializing: 0,
      fresh: 0,
    };
    for (const asset of matching) {
      const v = viewOf(asset);
      if (v in counts) counts[v] = (counts[v] ?? 0) + 1;
      if (
        asset.checks.some(
          (c) => c.status === "FAILED" || c.status === "EXECUTION_FAILED",
        )
      )
        counts.checks += 1;
    }

    return {
      items: filtered.slice(offset, offset + limit).map((asset) => {
        const s = assetStatus(asset);
        const failedChecks = asset.checks.filter(
          (c) => c.status === "FAILED" || c.status === "EXECUTION_FAILED",
        ).length;
        const passedChecks = asset.checks.filter(
          (c) => c.status === "SUCCEEDED",
        ).length;
        return {
          id: asset.id,
          name: asset.name,
          group: asset.group,
          kinds: asset.kinds,
          kindBadges: asset.kinds.map((k) => {
            const style = kindStyle(k);
            return {
              value: k,
              label: style.label,
              ...(style.icon ? { icon: style.icon } : {}),
              ...(style.color ? { color: style.color } : {}),
            };
          }),
          status: s.label,
          statusTone: s.tone,
          materializedAt: asset.latestMaterialization
            ? new Date(Number(asset.latestMaterialization)).toISOString()
            : null,
          checks: asset.checks.length
            ? failedChecks
              ? `${failedChecks} failing`
              : `${passedChecks} passed`
            : "—",
          checksTone: failedChecks
            ? "unavailable"
            : passedChecks
              ? "healthy"
              : "muted",
          partitions: asset.isPartitioned ? "Partitioned" : "—",
          owners: asset.owners.join(", ") || "—",
          materializable: asset.isMaterializable,
        };
      }),
      total: filtered.length,
      counts: { state: counts },
      choices: {
        group: [...new Set(all.map((a) => a.group).filter(Boolean))].sort(),
        kind: [...new Set(all.flatMap((a) => a.kinds))].sort(),
        location: [
          ...new Set(all.map((a) => a.repositoryLocationName).filter(Boolean)),
        ].sort(),
        owner: [...new Set(all.flatMap((a) => a.owners))].sort(),
      },
      supports: ["state", "group", "kind", "location", "owner"],
    };
  },
  refresh: poll("10s"),
});

export const jobsPage = defineResource({
  id: "jobs-page",
  input: pageInput.extend({ location: z.string().default("") }),
  query: async (
    { limit, offset, search, location },
    ctx: DagsterContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const [allJobs, allRuns, schedules, sensors] = await Promise.all([
      ctx.client.listJobs(),
      ctx.client.listRuns(),
      ctx.client.listSchedules(),
      ctx.client.listSensors(),
    ]);
    const needle = search.trim().toLowerCase();
    const filtered = allJobs.filter((job) => {
      if (location && job.repositoryLocationName !== location) return false;
      if (
        needle &&
        !`${job.name} ${job.description}`.toLowerCase().includes(needle)
      )
        return false;
      return true;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((job) => {
        const own = allRuns.filter((r) => r.jobName === job.name);
        const latest = own[0];
        const sched = schedules.filter((s) => s.jobName === job.name);
        const sens = sensors.filter((s) => s.jobNames.includes(job.name));
        const triggers = [
          ...sched.map((s) => s.cronSchedule || s.name),
          ...sens.map((s) => s.name),
        ];
        return {
          name: job.name,
          description: job.description || job.repositoryLocationName,
          repositoryLocationName: job.repositoryLocationName,
          repositoryName: job.repositoryName,
          triggeredBy: triggers.join(", ") || "Manual only",
          latestAt: latest?.startTime
            ? new Date(latest.startTime * 1000).toISOString()
            : null,
          latestStatus: latest ? runLabel(latest.status) : "No runs",
          latestTone: latest ? runTone(latest.status) : "muted",
          history: toHistory(own),
        };
      }),
      total: filtered.length,
      choices: {
        location: [
          ...new Set(
            allJobs.map((j) => j.repositoryLocationName).filter(Boolean),
          ),
        ].sort(),
      },
      supports: ["location"],
    };
  },
  refresh: poll("10s"),
});

export const automationPage = defineResource({
  id: "automation-page",
  input: pageInput.extend({
    kind: z.string().default("schedule"),
    state: z.string().default(""),
    location: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, kind, state, location },
    ctx: DagsterContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const [schedules, sensors] = await Promise.all([
      ctx.client.listSchedules(),
      ctx.client.listSensors(),
    ]);
    const all = [
      ...schedules.map((s) => ({
        kind: "schedule" as const,
        name: s.name,
        target: s.jobName,
        detail: s.cronSchedule,
        running: s.status === "RUNNING",
        stateId: s.stateId,
        repositoryLocationName: s.repositoryLocationName,
        repositoryName: s.repositoryName,
        lastTick: s.lastTick,
        nextTick: s.nextTick,
      })),
      ...sensors.map((s) => ({
        kind: "sensor" as const,
        name: s.name,
        target: s.jobNames.join(", "),
        detail: s.sensorType,
        running: s.status === "RUNNING",
        stateId: s.stateId,
        repositoryLocationName: s.repositoryLocationName,
        repositoryName: s.repositoryName,
        lastTick: s.lastTick,
        nextTick: null as number | null,
      })),
    ];

    const needle = search.trim().toLowerCase();
    const ofKind = all.filter((i) => i.kind === (kind || "schedule"));
    const filtered = ofKind.filter((i) => {
      if (location && i.repositoryLocationName !== location) return false;
      if (needle && !`${i.name} ${i.target}`.toLowerCase().includes(needle))
        return false;
      if (state === "running") return i.running;
      if (state === "stopped") return !i.running;
      if (state === "failing")
        return i.running && i.lastTick?.status === "FAILURE";
      return true;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((i) => ({
        kind: i.kind,
        name: i.name,
        target: i.target || "—",
        detail: i.detail,
        running: i.running,
        stateId: i.stateId,
        repositoryLocationName: i.repositoryLocationName,
        repositoryName: i.repositoryName,
        statusLabel: i.running ? "Running" : "Stopped",
        statusTone: i.running ? "healthy" : "muted",
        lastTickAt: i.lastTick
          ? new Date(i.lastTick.timestamp * 1000).toISOString()
          : null,
        lastTickStatus: i.lastTick?.status ?? "—",
        nextTickAt: i.nextTick
          ? new Date(i.nextTick * 1000).toISOString()
          : null,
      })),
      total: filtered.length,
      counts: {
        kind: {
          schedule: schedules.length,
          sensor: sensors.length,
        },
      },
      choices: {
        state: ["running", "stopped", "failing"],
        location: [
          ...new Set(all.map((i) => i.repositoryLocationName).filter(Boolean)),
        ].sort(),
      },
      supports: ["kind", "state", "location"],
    };
  },
  refresh: poll("10s"),
});

export const codeLocationsList = defineResource({
  id: "code-locations",
  query: async (_, ctx: DagsterContext) => {
    const locations = await (ctx.client.listCodeLocations?.() ??
      Promise.resolve([]));
    return locations
      .sort(
        (a, b) =>
          Number(a.loadStatus === "LOADED") - Number(b.loadStatus === "LOADED"),
      )
      .map((loc) => ({
        name: loc.name,
        status:
          loc.loadStatus === "LOADED" && !loc.error
            ? "Loaded"
            : "Failed to load",
        tone:
          loc.loadStatus === "LOADED" && !loc.error ? "healthy" : "unavailable",
        updatedAt: loc.updatedTimestamp
          ? new Date(loc.updatedTimestamp * 1000).toISOString()
          : null,
        definitions:
          [
            loc.assetCount ? `${loc.assetCount} assets` : null,
            loc.jobCount ? `${loc.jobCount} jobs` : null,
            loc.scheduleCount + loc.sensorCount
              ? `${loc.scheduleCount + loc.sensorCount} automation`
              : null,
          ]
            .filter(Boolean)
            .join(" · ") || "—",
        error: loc.error ?? "",
      }));
  },
  refresh: poll("15s"),
});

export const daemonsList = defineResource({
  id: "daemons",
  query: async (_, ctx: DagsterContext) => {
    const daemons = await (ctx.client.listDaemons?.() ?? Promise.resolve([]));
    return daemons.map((d) => ({
      daemonType: d.daemonType,
      status: d.healthy ? "Running" : "Unhealthy",
      tone: d.healthy ? "healthy" : "unavailable",
      lastHeartbeat: d.lastHeartbeatTime
        ? new Date(d.lastHeartbeatTime * 1000).toISOString()
        : null,
    }));
  },
  refresh: poll("10s"),
});

export const concurrencyList = defineResource({
  id: "concurrency",
  query: async (_, ctx: DagsterContext) => {
    const limits = await (ctx.client.listConcurrencyLimits?.() ??
      Promise.resolve([]));
    return limits.map((c) => ({
      id: c.concurrencyKey,
      name: c.concurrencyKey,
      used: c.activeSlotCount,
      limit: c.slotCount,
      queued: c.pendingStepCount,
      detail: `${c.activeSlotCount} of ${c.slotCount} slots used${c.pendingStepCount ? ` · ${c.pendingStepCount} waiting` : ""}`,
    }));
  },
  refresh: poll("5s"),
});
