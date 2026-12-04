import {
  defineResource,
  type FailureCardsData,
} from "@northgraindata/dsui-adapter-sdk";
import type { ClickHouseContext } from "../context.js";
import { bytes, compactCount, millis, oneLine } from "../format.js";
import { createClickHouseQueries } from "../queries.js";

export const overviewMetrics = defineResource({
  id: "overview-metrics",
  refresh: { kind: "poll", intervalMs: 2_000 },
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const [metrics, processes, cluster] = await Promise.all([
      q.serverMetrics(),
      q.listProcesses(),
      q.listClusterAndReplicas(),
    ]);
    const disk = metrics.disks[0];
    const diskShare =
      disk && disk.total > 0 ? (disk.total - disk.free) / disk.total : 0;
    const trouble = cluster.replicas.filter(
      (r) => r.readonly || r.delaySeconds > 300,
    );
    const longest = processes[0];
    return {
      runningCount: metrics.runningCount,
      longestNote: longest ? `Longest ${millis(longest.elapsedMs)}` : "Idle",
      memoryUsed: metrics.memoryUsed,
      memoryNote:
        metrics.memoryTotal > 0
          ? `of ${bytes(metrics.memoryTotal)}`
          : "Memory tracking",
      memoryShare:
        metrics.memoryTotal > 0
          ? Math.min(1, metrics.memoryUsed / metrics.memoryTotal)
          : 0,
      diskTitle: disk ? `Disk ${disk.name}` : "Disk",
      diskUsedLabel:
        disk && disk.total > 0 ? `${Math.round(diskShare * 100)}%` : "—",
      diskFreeLabel: disk ? `${bytes(disk.free)} free` : "No disk stats",
      diskShare,
      replicationValue:
        cluster.replicas.length === 0
          ? "No replicas"
          : trouble.length > 0
            ? `${trouble.length} of ${cluster.replicas.length}`
            : "In sync",
      replicationNote:
        cluster.replicas.length === 0
          ? "Single node"
          : trouble.length > 0
            ? "replicas need attention"
            : `${cluster.replicas.length} replicated tables`,
    };
  },
});

export const overviewIssues = defineResource({
  id: "overview-issues",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (
    _input: undefined,
    ctx: ClickHouseContext,
  ): Promise<FailureCardsData> => {
    const q = createClickHouseQueries(ctx.client);
    const [tables, mutations, cluster] = await Promise.all([
      q.listCatalogTables(),
      q.listMutations(),
      q.listClusterAndReplicas(),
    ]);

    const items: FailureCardsData["items"][number][] = [];

    for (const t of tables) {
      if (t.parts !== null && t.parts >= 150) {
        items.push({
          id: `parts-${t.key}`,
          title: `Too many parts: ${t.key}`,
          streak: 1,
          cause: `${t.parts.toLocaleString("en-US")} active parts; inserts risk hitting parts_to_throw_insert.`,
          detail: `Engine ${t.engine}`,
          path: `/catalog/${t.database}/${t.name}?tab=partitions`,
          log: [],
          history: [],
          record: {},
        });
      }
    }

    for (const m of mutations) {
      if (!m.done && m.failReason) {
        items.push({
          id: m.id,
          title: `Failed mutation: ${m.database}.${m.table}`,
          streak: 1,
          cause: m.failReason,
          detail: `${m.id} · ${m.partsLeft} parts left`,
          path: `/operations/mutations/${m.id}`,
          log: [m.command],
          history: [],
          record: { database: m.database, table: m.table, id: m.id },
        });
      }
    }

    for (const r of cluster.replicas) {
      if (r.readonly || r.delaySeconds > 300) {
        items.push({
          id: `replica-${r.database}.${r.table}`,
          title: r.readonly
            ? `Read-only replica: ${r.database}.${r.table}`
            : `Replica behind: ${r.database}.${r.table}`,
          streak: 1,
          cause: r.readonly
            ? "Replica lost ZooKeeper session and switched to read-only."
            : `${millis(r.delaySeconds * 1000)} behind leader (${r.queueSize} in queue).`,
          detail: `${r.active} of ${r.total} replicas active`,
          path: `/cluster/replicas/${r.database}.${r.table}`,
          log: [],
          history: [],
          record: {},
        });
      }
    }

    return {
      title: "Issues",
      total: items.length,
      items: items.slice(0, 3),
      all: { label: "See catalog", path: "/catalog" },
      calm: {
        title: "Nothing is failing",
        text: "No parts nearing limit, no stuck mutations, no lagging replicas and no failed materialized views.",
        action: { label: "See queries", path: "/queries" },
      },
    };
  },
});

export const costliestPatterns = defineResource({
  id: "costliest-patterns",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const patterns = await q.listQueryPatterns();
    const top = patterns.slice(0, 5);
    const most = Math.max(1, ...top.map((p) => p.runs * p.p50));
    return {
      empty: "No finished queries in the last 24 hours.",
      items: top.map((p) => {
        const total = p.runs * p.p50;
        return {
          key: p.hash,
          path: `/queries/patterns/${p.hash}`,
          title: oneLine(p.sample),
          mono: true,
          detail: `${compactCount(p.runs)} runs · p50 ${millis(p.p50)}`,
          figure: {
            text: millis(total),
            share: Math.max(0.03, total / most),
          },
        };
      }),
    };
  },
});

export const recentErrors = defineResource({
  id: "recent-errors",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const execs = await q.listExecutions();
    const failed = execs.filter((e) => e.exceptionCode !== 0).slice(0, 5);
    return {
      empty: "No failed queries in the last 24 hours.",
      items: failed.map((e) => ({
        key: e.id,
        path: `/queries/${e.id}`,
        title: oneLine(e.query),
        mono: true,
        at: e.at,
        detail: e.exception.split("\n")[0] ?? `Code ${e.exceptionCode}`,
      })),
    };
  },
});
