import {
  defineResource,
  type FailureCardsData,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import { bytes, compactCount, millis, oneLine } from "../format.js";

const HIDDEN_QUERY = "Statement hidden from this role";

export const overviewMetrics = defineResource({
  id: "overview-metrics",
  refresh: { kind: "poll", intervalMs: 2_000 },
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const [metrics, sessions] = await Promise.all([
      ctx.client.q.serverMetrics(),
      ctx.client.q.listSessions(),
    ]);
    const oldest = [...sessions]
      .filter((s) => s.transactionStart)
      .sort((a, b) => b.transactionMs - a.transactionMs)[0];
    return {
      connections: metrics.connections,
      connectionsNote: `of ${metrics.maxConnections} allowed`,
      connectionsShare:
        metrics.maxConnections > 0
          ? Math.min(1, metrics.connections / metrics.maxConnections)
          : 0,
      cacheHitLabel: `${(metrics.cacheHit * 100).toFixed(1)}%`,
      diskBytes: metrics.diskBytes,
      diskNote: `${metrics.databaseCount} ${metrics.databaseCount === 1 ? "database" : "databases"}`,
      oldestTxSince: oldest?.transactionStart ?? null,
      oldestTxValue: oldest ? millis(oldest.transactionMs) : "None",
      oldestTxNote: oldest ? oldest.application : "No open transactions",
      oldestTxPath: oldest ? `/queries/sessions/${oldest.pid}` : "/queries",
    };
  },
});

export const overviewIssues = defineResource({
  id: "overview-issues",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (
    _input: undefined,
    ctx: PostgreSQLContext,
  ): Promise<FailureCardsData> => {
    const [sessions, replication, catalog] = await Promise.all([
      ctx.client.q.listSessions(),
      ctx.client.q.listReplication(),
      ctx.client.q.listCatalogObjects(),
    ]);

    const waitingCountByPid = new Map<number, number>();
    for (const s of sessions) {
      for (const blockerPid of s.blockedBy) {
        waitingCountByPid.set(
          blockerPid,
          (waitingCountByPid.get(blockerPid) ?? 0) + 1,
        );
      }
    }

    const items: FailureCardsData["items"][number][] = [];

    for (const s of sessions) {
      const waiting = waitingCountByPid.get(s.pid) ?? 0;
      if (waiting > 0 && s.blockedBy.length === 0) {
        items.push({
          id: `lock-${s.pid}`,
          title: `${waiting} ${waiting === 1 ? "session" : "sessions"} blocked by ${s.application}`,
          streak: 1,
          cause: `PID ${s.pid} is ${s.state} and holds locks the others wait for.`,
          detail: `In its transaction for ${millis(s.transactionMs)}`,
          path: `/queries/sessions/${s.pid}`,
          log: [s.query || HIDDEN_QUERY],
          history: [],
          record: { pid: String(s.pid) },
        });
      }
    }

    for (const slot of replication.slots) {
      if (!slot.active) {
        items.push({
          id: `slot-${slot.name}`,
          title: `Inactive replication slot: ${slot.name}`,
          streak: 1,
          cause: `No consumer is reading it, and it keeps ${bytes(slot.retained)} of WAL on disk.`,
          detail: `${slot.type} slot · WAL status ${slot.status}`,
          path: "/replication",
          log: [],
          history: [],
          record: { name: slot.name },
        });
      }
    }

    if (replication.archiver.failed > 0 && replication.archiver.lastFailed) {
      items.push({
        id: "archiver",
        title: "WAL archiving is failing",
        streak: replication.archiver.failed,
        cause: replication.archiver.lastFailedWal
          ? `archive_command failed for ${replication.archiver.lastFailedWal}`
          : "archive_command failed on recent WAL segments",
        detail: `${replication.archiver.failed.toLocaleString("en-US")} failures`,
        at: replication.archiver.lastFailed,
        path: "/replication",
        log: [],
        history: [],
        record: {},
      });
    }

    for (const replica of replication.replicas) {
      if (replica.replayMs > 60_000) {
        items.push({
          id: `replica-${replica.name}`,
          title: `Replica behind: ${replica.name}`,
          streak: 1,
          cause: `${millis(replica.replayMs)} behind the primary, ${bytes(replica.behind)} still to replay`,
          detail: `${replica.state} · ${replica.sync}`,
          path: "/replication",
          log: [],
          history: [],
          record: { name: replica.name },
        });
      }
    }

    for (const obj of catalog) {
      if (obj.invalidIndexes > 0) {
        items.push({
          id: `${obj.key}-invalid-index`,
          title: `Invalid index: ${obj.schema}.${obj.name}`,
          streak: 1,
          cause: `${obj.invalidIndexes} index failed to build and is ignored by the planner.`,
          detail: `Database ${obj.database}`,
          path: `/catalog/${obj.database}/${obj.schema}/${obj.kind}/${obj.name}?tab=indexes`,
          log: [],
          history: [],
          record: {},
        });
      }
      if (
        obj.deadRows !== null &&
        obj.liveRows !== null &&
        obj.deadRows > 10_000
      ) {
        const share = obj.deadRows / Math.max(1, obj.deadRows + obj.liveRows);
        if (share > 0.2) {
          items.push({
            id: `${obj.key}-vacuum`,
            title: `Vacuum needed: ${obj.schema}.${obj.name}`,
            streak: 1,
            cause: `${(share * 100).toFixed(1)}% dead rows (${compactCount(obj.deadRows)} dead tuples).`,
            detail: `Database ${obj.database}`,
            path: `/catalog/${obj.database}/${obj.schema}/${obj.kind}/${obj.name}`,
            log: [],
            history: [],
            record: {},
          });
        }
      }
    }

    return {
      title: "Issues",
      total: items.length,
      items: items.slice(0, 3),
      all: { label: "See running queries", path: "/queries" },
      calm: {
        title: "Nothing is failing",
        text: "No blocked sessions, inactive slots, failed archiving, lagging replicas, invalid indexes or tables waiting for vacuum.",
        action: { label: "See running queries", path: "/queries" },
      },
    };
  },
});

export const longestSessions = defineResource({
  id: "longest-sessions",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const sessions = await ctx.client.q.listSessions();
    const active = sessions
      .filter((s) => s.state !== "idle")
      .sort((a, b) => b.runningMs - a.runningMs)
      .slice(0, 5);
    return {
      empty: "No active queries.",
      items: active.map((s) => ({
        key: String(s.pid),
        path: `/queries/sessions/${s.pid}`,
        title: oneLine(s.query) || HIDDEN_QUERY,
        mono: true,
        detail: `${s.application} · ${s.user}`,
        ...(s.queryStart ? { since: s.queryStart } : {}),
      })),
    };
  },
});

export const costliestStatements = defineResource({
  id: "costliest-statements",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const res = await ctx.client.q.listStatements();
    if (!res.available) {
      return {
        empty: "pg_stat_statements is not enabled.",
        items: [],
      };
    }
    const top = res.items.slice(0, 5);
    const most = top[0]?.totalMs ?? 1;
    return {
      empty: "No recorded statements yet.",
      items: top.map((item) => ({
        key: item.id,
        path: `/queries/statements/${item.id}`,
        title: oneLine(item.query),
        mono: true,
        detail: `${item.calls.toLocaleString("en-US")} calls`,
        figure: {
          text: millis(item.totalMs),
          share: Math.max(0.03, item.totalMs / Math.max(1, most)),
        },
      })),
    };
  },
});
