import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { ClickHouseContext } from "../context.js";
import { bytes, compactCount, millis, oneLine } from "../format.js";
import { createClickHouseQueries } from "../queries.js";

const processInput = pageInput.extend({
  user: z.string().default(""),
});

export const processesPage = defineResource({
  id: "processes-page",
  input: processInput,
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async (
    { limit, offset, search, user },
    ctx: ClickHouseContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listProcesses();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((p) => {
      if (user && p.user !== user) return false;
      if (
        needle &&
        !`${p.queryId} ${p.query} ${p.user}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((p) => ({
        queryId: p.queryId,
        queryLine: oneLine(p.query),
        meta: `${p.user} · ${compactCount(p.readRows)} rows (${bytes(p.readBytes)})`,
        memoryLabel: bytes(p.memoryBytes),
        elapsed: {
          since: p.startedAt,
          active: true,
          label: millis(p.elapsedMs),
        },
      })),
      total: filtered.length,
      choices: {
        user: [...new Set(all.map((p) => p.user).filter(Boolean))].sort(),
      },
      supports: ["user"],
    };
  },
});

const patternInput = pageInput.extend({
  user: z.string().default(""),
  kind: z.string().default(""),
  sort: z.enum(["total", "p95", "read", "memory"]).default("total"),
});

export const patternsPage = defineResource({
  id: "patterns-page",
  input: patternInput,
  query: async (
    { limit, offset, search, user, kind, sort },
    ctx: ClickHouseContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listQueryPatterns();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((p) => {
      if (user && p.user !== user) return false;
      if (kind && p.kind !== kind) return false;
      if (needle && !p.sample.toLowerCase().includes(needle)) return false;
      return true;
    });
    filtered.sort((a, b) => {
      if (sort === "p95") return b.p95 - a.p95;
      if (sort === "read") return b.totalReadBytes - a.totalReadBytes;
      if (sort === "memory") return b.peakMemory - a.peakMemory;
      return b.runs * b.p50 - a.runs * a.p50;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((p) => ({
        hash: p.hash,
        queryLine: oneLine(p.sample),
        meta: `${p.user} · ${p.kind}`,
        runsLabel: compactCount(p.runs),
        p50Label: millis(p.p50),
        p95Label: millis(p.p95),
        metricLabel:
          sort === "memory"
            ? bytes(p.peakMemory)
            : sort === "read"
              ? bytes(p.totalReadBytes)
              : millis(p.runs * p.p50),
      })),
      total: filtered.length,
      choices: {
        user: [...new Set(all.map((p) => p.user).filter(Boolean))].sort(),
        kind: [...new Set(all.map((p) => p.kind).filter(Boolean))].sort(),
      },
      supports: ["user", "kind", "sort"],
    };
  },
});

export const patternDetail = defineResource({
  id: "pattern-detail",
  input: z.object({ hash: z.string() }),
  query: async ({ hash }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const patterns = await q.listQueryPatterns();
    const p = patterns.find((item) => item.hash === hash);
    if (!p) throw new Error(`Query pattern ${hash} not found.`);
    return {
      hash: p.hash,
      title: `Pattern ${p.hash.slice(0, 12)}`,
      query: p.sample,
      sqlPath: `/sql?sql=${encodeURIComponent(p.sample)}`,
      tiles: [
        { label: "Runs (24 h)", value: p.runs.toLocaleString("en-US") },
        { label: "p50", value: millis(p.p50) },
        { label: "p95", value: millis(p.p95) },
        { label: "Total read", value: bytes(p.totalReadBytes) },
        { label: "Peak memory", value: bytes(p.peakMemory) },
      ],
    };
  },
});

const executionInput = pageInput.extend({
  state: z.enum(["", "ok", "failed"]).default(""),
  user: z.string().default(""),
});

export const executionsPage = defineResource({
  id: "executions-page",
  input: executionInput,
  query: async (
    { limit, offset, search, state, user },
    ctx: ClickHouseContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listExecutions();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((e) => {
      const isFailed = e.exceptionCode !== 0;
      if (state === "ok" && isFailed) return false;
      if (state === "failed" && !isFailed) return false;
      if (user && e.user !== user) return false;
      if (
        needle &&
        !`${e.id} ${e.query} ${e.user}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((e) => ({
        id: e.id,
        queryLine: oneLine(e.query),
        meta:
          e.exceptionCode !== 0
            ? `${e.user} · ${e.exception.split("\n")[0]}`
            : `${e.user} · ${e.kind}`,
        stateTone: e.exceptionCode !== 0 ? "unavailable" : "healthy",
        stateLabel: e.exceptionCode !== 0 ? "Failed" : "Finished",
        user: e.user,
        durationLabel: millis(e.durationMs),
        readLabel: `${compactCount(e.readRows)} rows`,
        readDetail: bytes(e.readBytes),
        memoryLabel: bytes(e.memoryBytes),
        at: e.at,
      })),
      total: filtered.length,
      choices: {
        user: [...new Set(all.map((e) => e.user).filter(Boolean))].sort(),
      },
      supports: ["state", "user"],
    };
  },
});

export const executionDetail = defineResource({
  id: "execution-detail",
  input: z.object({ id: z.string() }),
  query: async ({ id }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listExecutions();
    const e = all.find((item) => item.id === id);
    if (e) {
      return {
        id: e.id,
        title: `Query ${e.id.slice(0, 12)}`,
        query: e.query,
        sqlPath: `/sql?sql=${encodeURIComponent(e.query)}`,
        exception: e.exception,
        exceptions: e.exception ? [{ text: e.exception }] : [],
        tiles: [
          { label: "Status", value: e.exceptionCode ? "Failed" : "Finished" },
          { label: "Duration", value: millis(e.durationMs) },
          {
            label: "Read",
            value: `${compactCount(e.readRows)} rows (${bytes(e.readBytes)})`,
          },
          { label: "Memory", value: bytes(e.memoryBytes) },
        ],
      };
    }
    const procs = await q.listProcesses();
    const p = procs.find((item) => item.queryId === id);
    if (!p) throw new Error(`Query ${id} not found.`);
    return {
      id: p.queryId,
      title: `Query ${p.queryId.slice(0, 12)}`,
      query: p.query,
      sqlPath: `/sql?sql=${encodeURIComponent(p.query)}`,
      exception: "",
      exceptions: [],
      tiles: [
        { label: "Status", value: "Running" },
        { label: "Duration", value: millis(p.elapsedMs), since: p.startedAt },
        {
          label: "Read",
          value: `${compactCount(p.readRows)} rows (${bytes(p.readBytes)})`,
        },
        { label: "Memory", value: bytes(p.memoryBytes) },
      ],
    };
  },
});
