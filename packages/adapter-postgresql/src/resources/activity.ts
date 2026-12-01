import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import { bytes, compactCount, millis, oneLine } from "../format.js";

const HIDDEN_QUERY = "Statement hidden from this role";

const sessionInput = pageInput.extend({
  state: z
    .enum(["", "active", "idle in transaction", "idle", "blocked"])
    .default(""),
  user: z.string().default(""),
  database: z.string().default(""),
});

function sessionStateOf(
  s: {
    pid: number;
    state: string;
    blockedBy: number[];
    waitEventType: string | null;
    waitEvent: string | null;
  },
  waitingOnCount: number,
) {
  if (s.blockedBy.length > 0) {
    return {
      tone: "unavailable",
      label: "Waiting for a lock",
      waitDetail: `Blocked by PID ${s.blockedBy.join(", ")}`,
    };
  }
  if (s.state === "idle in transaction") {
    return {
      tone: waitingOnCount > 0 ? "unavailable" : "warning",
      label: "Idle in transaction",
      waitDetail:
        waitingOnCount > 0
          ? `${waitingOnCount} ${waitingOnCount === 1 ? "session waits" : "sessions wait"} behind it`
          : "",
    };
  }
  if (s.state === "active") {
    return {
      tone: "info",
      label: "Active",
      waitDetail:
        waitingOnCount > 0
          ? `${waitingOnCount} ${waitingOnCount === 1 ? "session waits" : "sessions wait"} behind it`
          : s.waitEventType && s.waitEvent
            ? `${s.waitEventType}: ${s.waitEvent}`
            : "",
    };
  }
  return {
    tone: "muted",
    label: "Idle",
    waitDetail: "",
  };
}

export const sessionsPage = defineResource({
  id: "sessions-page",
  input: sessionInput,
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async (
    { limit, offset, search, state, user, database },
    ctx: PostgreSQLContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.q.listSessions();
    const waitingCount = new Map<number, number>();
    for (const s of all) {
      for (const b of s.blockedBy) {
        waitingCount.set(b, (waitingCount.get(b) ?? 0) + 1);
      }
    }
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((s) => {
      if (state === "blocked" && s.blockedBy.length === 0) return false;
      if (state && state !== "blocked" && s.state !== state) return false;
      if (user && s.user !== user) return false;
      if (database && s.database !== database) return false;
      if (
        needle &&
        !`${s.pid} ${s.query} ${s.application} ${s.user} ${s.database}`
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((s) => {
        const info = sessionStateOf(s, waitingCount.get(s.pid) ?? 0);
        return {
          pid: s.pid,
          queryLine: oneLine(s.query) || HIDDEN_QUERY,
          meta: `PID ${s.pid} · ${s.application} · ${s.user} · ${s.database}`,
          stateLabel: info.label,
          stateTone: info.tone,
          waitDetail: info.waitDetail,
          runningFor: {
            since: s.queryStart,
            active: s.state !== "idle",
            label: millis(s.runningMs),
          },
          canCancel: s.state === "active" || s.blockedBy.length > 0,
        };
      }),
      total: filtered.length,
      choices: {
        user: [...new Set(all.map((s) => s.user).filter(Boolean))].sort(),
        database: [
          ...new Set(all.map((s) => s.database).filter(Boolean)),
        ].sort(),
      },
      supports: ["state", "user", "database"],
    };
  },
});

export const sessionDetail = defineResource({
  id: "session-detail",
  input: z.object({ pid: z.coerce.number() }),
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async ({ pid }, ctx: PostgreSQLContext) => {
    const all = await ctx.client.q.listSessions();
    const session = all.find((s) => s.pid === pid);
    if (!session) throw new Error(`Session PID ${pid} is no longer running.`);
    const waiting = all.filter((s) => s.blockedBy.includes(pid));
    const info = sessionStateOf(session, waiting.length);
    return {
      pid: session.pid,
      title: `Session ${session.pid}`,
      facts: [
        { kind: "state", label: info.label, tone: info.tone },
        {
          kind: "text",
          label: `${session.application} · ${session.user} · ${session.database}`,
        },
      ],
      query: session.query || HIDDEN_QUERY,
      canCancel: session.state === "active" || session.blockedBy.length > 0,
      tiles: [
        { label: "State", value: info.label },
        {
          label: "Running for",
          value: millis(session.runningMs),
          ...(session.state !== "idle" && session.queryStart
            ? { since: session.queryStart }
            : {}),
        },
        {
          label: "Wait",
          value:
            session.waitEventType && session.waitEvent
              ? `${session.waitEventType}: ${session.waitEvent}`
              : "None",
        },
        { label: "Client", value: session.client },
      ],
    };
  },
});

export const sessionBlockers = defineResource({
  id: "session-blockers",
  input: z.object({ pid: z.coerce.number() }),
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async ({ pid }, ctx: PostgreSQLContext) => {
    const all = await ctx.client.q.listSessions();
    const session = all.find((s) => s.pid === pid);
    if (!session) return [];
    return all
      .filter((s) => session.blockedBy.includes(s.pid))
      .map((b) => ({
        pid: b.pid,
        queryLine: oneLine(b.query) || HIDDEN_QUERY,
        meta: `PID ${b.pid} · ${b.application} · ${b.user}`,
        runningFor: millis(b.runningMs),
      }));
  },
});

export const sessionWaiting = defineResource({
  id: "session-waiting",
  input: z.object({ pid: z.coerce.number() }),
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async ({ pid }, ctx: PostgreSQLContext) => {
    const all = await ctx.client.q.listSessions();
    return all
      .filter((s) => s.blockedBy.includes(pid))
      .map((w) => ({
        pid: w.pid,
        queryLine: oneLine(w.query) || HIDDEN_QUERY,
        meta: `PID ${w.pid} · ${w.application} · ${w.user}`,
        runningFor: millis(w.runningMs),
      }));
  },
});

const statementInput = pageInput.extend({
  sort: z.enum(["total", "mean", "calls"]).default("total"),
});

export const statementsPage = defineResource({
  id: "statements-page",
  input: statementInput,
  query: async (
    { limit, offset, search, sort },
    ctx: PostgreSQLContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const res = await ctx.client.q.listStatements();
    if (!res.available) {
      return { items: [], total: 0, supports: ["sort"] };
    }
    const needle = search.trim().toLowerCase();
    const filtered = res.items.filter(
      (item) => !needle || item.query.toLowerCase().includes(needle),
    );
    filtered.sort((a, b) => {
      if (sort === "mean") return b.meanMs - a.meanMs;
      if (sort === "calls") return b.calls - a.calls;
      return b.totalMs - a.totalMs;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        id: item.id,
        queryLine: oneLine(item.query),
        meta: `${compactCount(item.calls)} calls · ${compactCount(item.rows)} rows`,
        totalTime: millis(item.totalMs),
        meanTime: millis(item.meanMs),
        cacheHit: `${(item.cacheHit * 100).toFixed(1)}%`,
        tempSpilled:
          item.tempBlksWritten > 0 ? bytes(item.tempBlksWritten * 8192) : "—",
      })),
      total: filtered.length,
      supports: ["sort"],
    };
  },
});

export const statementDetail = defineResource({
  id: "statement-detail",
  input: z.object({ id: z.string() }),
  query: async ({ id }, ctx: PostgreSQLContext) => {
    const res = await ctx.client.q.listStatements();
    const item = res.items.find((s) => s.id === id);
    if (!item) throw new Error(`Statement ${id} not found.`);
    return {
      id: item.id,
      title: `Statement ${item.id}`,
      query: item.query,
      sqlPath: `/sql?sql=${encodeURIComponent(item.query)}`,
      tiles: [
        { label: "Total time", value: millis(item.totalMs) },
        { label: "Mean", value: millis(item.meanMs) },
        { label: "Calls", value: item.calls.toLocaleString("en-US") },
        { label: "Rows", value: compactCount(item.rows) },
        { label: "Cache hit", value: `${(item.cacheHit * 100).toFixed(1)}%` },
        {
          label: "Temp spilled",
          value:
            item.tempBlksWritten > 0
              ? bytes(item.tempBlksWritten * 8192)
              : "0 B",
        },
      ],
    };
  },
});

// Retained for cancel-query invalidation and health checks.
export const activity = defineResource({
  id: "activity",
  input: z.object({
    database: z.string().optional(),
    state: z.string().optional(),
  }),
  query: (input, ctx: PostgreSQLContext) => ctx.client.listActivity(input),
});
