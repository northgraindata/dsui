import {
  defineResource,
  type FailureCard,
  type FailureCardsData,
  poll,
  type StatTile,
  type SummaryData,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { SnowflakeContext } from "../context.js";

function oneLine(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

const emptyInput = z.object({});

export const homeFailures = defineResource<
  typeof emptyInput,
  FailureCardsData,
  SnowflakeContext
>({
  id: "home-failures",
  input: emptyInput,
  query: async (_, ctx): Promise<FailureCardsData> => {
    const [tasks, dynamicTables, pipes] = await Promise.all([
      ctx.client.listTasks(),
      ctx.client.listDynamicTables(),
      ctx.client.listPipes(),
    ]);

    const cards: FailureCard[] = [];

    for (const task of tasks) {
      if (!task.suspendedByFailures && task.result !== "FAILED") continue;
      const lines = (task.error ?? "Task execution failed").split("\n");
      cards.push({
        id: `task:${task.key}`,
        title: task.name,
        streak: task.history.filter((s) => s === "FAILED").length || 1,
        cause: lines[0] ?? "Task execution failed",
        detail: `${task.database}.${task.schema} · ${task.warehouse}`,
        ...(task.last ? { at: task.last } : {}),
        path: `/transformation/${encodeURIComponent(task.key)}`,
        log: lines,
        history: task.history.map((state) => ({
          label:
            state === "FAILED"
              ? "Failed"
              : state === "SKIPPED"
                ? "Skipped"
                : "Succeeded",
          tone:
            state === "FAILED"
              ? "unavailable"
              : state === "SKIPPED"
                ? "muted"
                : "healthy",
          startedAt: task.last ?? "",
          durationMs: null,
        })),
        record: { key: task.key },
      });
    }

    for (const dt of dynamicTables) {
      if (dt.state === "SUCCEEDED") continue;
      const lines = (dt.error ?? "Dynamic table refresh failed").split("\n");
      cards.push({
        id: `dt:${dt.key}`,
        title: dt.name,
        streak: dt.history.filter((ok) => !ok).length || 1,
        cause: lines[0] ?? "Dynamic table refresh failed",
        detail: `${dt.database}.${dt.schema} · ${dt.warehouse}`,
        ...(dt.last ? { at: dt.last } : {}),
        path: `/catalog/${encodeURIComponent(dt.key)}?tab=Refreshes`,
        log: lines,
        history: dt.history.map((ok) => ({
          label: ok ? "Succeeded" : "Failed",
          tone: ok ? "healthy" : "unavailable",
          startedAt: dt.last ?? "",
          durationMs: null,
        })),
        record: { key: dt.key },
      });
    }

    for (const pipe of pipes) {
      if (pipe.state === "RUNNING" || pipe.state === "PAUSED") continue;
      cards.push({
        id: `pipe:${pipe.key}`,
        title: pipe.name,
        streak: 1,
        cause: `Pipe is ${pipe.state.toLowerCase().replaceAll("_", " ")}`,
        detail: `${pipe.database}.${pipe.schema}`,
        path: "/ingestion?tab=Pipes",
        log: [`Execution state: ${pipe.state}`],
        history: [],
        record: { key: pipe.key },
      });
    }

    return {
      title: "Failing now",
      total: cards.length,
      items: cards.slice(0, 3),
      all: { label: "See transformation", path: "/transformation" },
      calm: {
        title: "Nothing is failing",
        text: "No failing tasks, dynamic tables, pipes or streams, and no queued queries.",
        action: { label: "See queries", path: "/queries" },
      },
    };
  },
  refresh: poll("10s"),
});

export const homeMetrics = defineResource<
  typeof emptyInput,
  { tiles: StatTile[] }[],
  SnowflakeContext
>({
  id: "home-metrics",
  input: emptyInput,
  query: async (_, ctx) => {
    const [warehouses, access] = await Promise.all([
      ctx.client.listWarehouses(),
      ctx.client.accountUsageAccess(),
    ]);
    const started = warehouses.filter((w) => w.state !== "SUSPENDED").length;
    const queued = warehouses.reduce((sum, w) => sum + (w.queued ?? 0), 0);

    const tiles: StatTile[] = [
      {
        label: "Warehouses running",
        value: started,
        detail: `of ${warehouses.length}`,
      },
      {
        label: "Queued queries",
        value: queued,
        detail: queued ? "waiting for a warehouse" : "Nothing is waiting",
        ...(queued ? { tone: "warning" } : {}),
      },
    ];

    if (access.available) {
      const [usage, storage] = await Promise.all([
        ctx.client.usageSummary(),
        ctx.client.storageByDatabase(),
      ]);
      const totalGb = storage.reduce((sum, db) => sum + db.storageGb, 0);
      tiles.push(
        {
          label: "Credits, 7 days",
          value: Math.round(usage.credits7d).toLocaleString("en"),
          detail: "up to 3 hours behind",
        },
        {
          label: "Storage",
          value: formatBytes(totalGb * 1024 ** 3),
          detail: `${storage.length} databases`,
        },
      );
    }

    return [{ tiles }];
  },
  refresh: poll("2s"),
});

export const homeRunningQueries = defineResource<
  typeof emptyInput,
  SummaryData,
  SnowflakeContext
>({
  id: "home-running-queries",
  input: emptyInput,
  query: async (_, ctx): Promise<SummaryData> => {
    const entries = await ctx.client.listQueryHistory(50);
    const live = entries.filter(
      (q) => q.status === "RUNNING" || q.status === "QUEUED",
    );
    return {
      count: live.length,
      empty: "Nothing is running or queued right now.",
      items: live.slice(0, 5).map((q) => ({
        key: q.queryId,
        title: oneLine(q.text),
        mono: true,
        detail: `${q.status === "QUEUED" ? "Queued" : "Running"} ${q.elapsed} · ${q.user ?? "—"} · ${q.warehouse ?? "—"}`,
        path: `/queries/${q.queryId}`,
      })),
    };
  },
  refresh: poll("2s"),
});

export const homeSlowestQueries = defineResource<
  typeof emptyInput,
  SummaryData,
  SnowflakeContext
>({
  id: "home-slowest-queries",
  input: emptyInput,
  query: async (_, ctx): Promise<SummaryData> => {
    const slow = await ctx.client.slowQueries().catch(() => []);
    const top = slow.slice(0, 5);
    const maxSec = top[0]?.elapsedSeconds || 1;
    return {
      empty: "No completed queries recorded.",
      items: top.map((q) => ({
        key: q.queryId,
        title: oneLine(q.text),
        mono: true,
        detail: `${q.user ?? "—"} · ${q.warehouse ?? "—"}`,
        path: `/queries/${q.queryId}`,
        figure: {
          text: `${q.elapsedSeconds.toFixed(1)} s`,
          share: q.elapsedSeconds / maxSec,
        },
      })),
    };
  },
  refresh: poll("30s"),
});
