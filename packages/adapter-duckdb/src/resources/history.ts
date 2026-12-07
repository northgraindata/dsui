import type { FailureCardsData } from "@northgraindata/dsui-adapter-sdk";
import {
  defineResource,
  type Page,
  pageInput,
  poll,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";
import { queryHistoryStore } from "../stores/index.js";
import { bytes, byteValue } from "./runtime.js";

type Ctx = DuckDbContext & ResourceRuntimeContext;

function duration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export const queryHistory = defineResource({
  id: "query-history",
  input: pageInput.extend({
    status: z.enum(["", "SUCCESS", "ERROR", "RUNNING"]).default(""),
    source: z.enum(["", "EVERYONE"]).default(""),
  }),
  query: async (
    { limit, offset, search, status, source },
    ctx: Ctx,
  ): Promise<Page<Record<string, unknown>>> => {
    const server = ctx.config.method === "quack";
    const choices = [
      ...(server ? [{ label: "Running", value: "RUNNING", tone: "info" }] : []),
      { label: "Failed", value: "ERROR" },
    ];
    const filterChoices = {
      status: choices,
      ...(server
        ? { source: [{ label: "All clients", value: "EVERYONE" }] }
        : {}),
    };
    if (source === "EVERYONE" && !status && server) {
      const needle = search.replaceAll("'", "''");
      const where = `message_type = 'PREPARE_REQUEST' AND query IS NOT NULL AND server IS NULL${needle ? ` AND query ILIKE '%${needle}%'` : ""}`;
      const [result, count] = await Promise.all([
        ctx.client.execute(
          `SELECT timestamp, quack_connection_id, query FROM duckdb_logs_parsed('Quack') WHERE ${where} ORDER BY timestamp DESC LIMIT ${limit} OFFSET ${offset}`,
        ),
        ctx.client.execute(
          `SELECT count(*) AS total FROM duckdb_logs_parsed('Quack') WHERE ${where}`,
        ),
      ]);
      return {
        items: result.rows.map((row) => ({
          startedAt: String(row.timestamp ?? ""),
          sql: String(row.query ?? ""),
          detail: `Connection ${String(row.quack_connection_id ?? "")}`,
          elapsed: "—",
          rows: "—",
          path: `/query?sql=${encodeURIComponent(String(row.query ?? ""))}`,
        })),
        total: Number(count.rows[0]?.total ?? 0),
        supports: ["status", "source"],
        choices: filterChoices,
      };
    }
    if (status === "RUNNING" && server) {
      const result = await ctx.client.execute(
        "SELECT * FROM quack_active_connections() WHERE lower(state) = 'active'",
      );
      const rows = result.rows
        .filter(
          (row) =>
            !String(row.query ?? "")
              .toLowerCase()
              .includes("quack_active_connections()"),
        )
        .filter(
          (row) =>
            !search ||
            String(row.query ?? "")
              .toLowerCase()
              .includes(search.toLowerCase()),
        )
        .map((row) => ({
          id: String(row.quack_connection_id ?? row.connection_id ?? ""),
          sql: String(row.query ?? ""),
          startedAt: String(row.query_started_at ?? ""),
          statusTone: "info",
          elapsed: "Running",
          rows: "—",
          detail: `Connection ${String(row.quack_connection_id ?? row.connection_id ?? "")}`,
          path: `/query?sql=${encodeURIComponent(String(row.query ?? ""))}`,
        }));
      return {
        items: rows.slice(offset, offset + limit),
        total: rows.length,
        supports: ["status"],
        choices: filterChoices,
      };
    }
    const entries = ctx.stores.get(queryHistoryStore).get().entries;
    const filtered = entries.filter(
      (entry) =>
        (!status || entry.status === status) &&
        (!search ||
          entry.sql.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
    );
    return {
      items: filtered.slice(offset, offset + limit).map((entry) => ({
        ...entry,
        statusLabel: entry.status === "ERROR" ? "Failed" : "Succeeded",
        statusTone: entry.status === "ERROR" ? "unavailable" : "healthy",
        elapsed: duration(entry.elapsedMs),
        rows:
          entry.status === "ERROR" ? "—" : entry.rows.toLocaleString("en-US"),
        detail: entry.message?.split("\n")[0] ?? "",
        path: `/activity/${entry.id}`,
      })),
      total: filtered.length,
      choices: filterChoices,
      supports: server ? ["status", "source"] : ["status"],
    };
  },
  refresh: poll("10s"),
});

export const quackLogPrompt = defineResource({
  id: "quack-log-prompt",
  query: async (_input: undefined, ctx: Ctx) => {
    if (ctx.config.method !== "quack") return [];
    const result = await ctx.client.execute(
      "SELECT current_setting('enable_logging') AS enabled, current_setting('enabled_log_types') AS types, current_setting('logging_mode') AS mode",
    );
    const row = result.rows[0];
    const enabled =
      Boolean(row?.enabled) &&
      row?.enabled !== "0" &&
      (String(row?.mode) !== "ENABLE_SELECTED" ||
        String(row?.types)
          .split(",")
          .some((type) => type.trim().toLowerCase() === "quack"));
    return enabled ? [] : [{ available: true }];
  },
  refresh: poll("10s"),
});

export const queryHistoryEntry = defineResource({
  id: "query-history-entry",
  input: z.object({ id: z.string() }),
  query: ({ id }, ctx: Ctx) => {
    const entry = ctx.stores
      .get(queryHistoryStore)
      .get()
      .entries.find((item) => item.id === id);
    if (!entry)
      throw new Error("This query is no longer in the recent history.");
    return {
      ...entry,
      statusLabel:
        entry.status === "ERROR" ? "Query failed" : "Query succeeded",
      statusTone: entry.status === "ERROR" ? "unavailable" : "healthy",
      detail:
        entry.message ??
        `${entry.rows.toLocaleString()} rows in ${entry.elapsedMs} ms`,
      errors: entry.message ? [{ value: entry.message }] : [],
      sqlPath: `/query?sql=${encodeURIComponent(entry.sql)}`,
      durationLabel: duration(entry.elapsedMs),
      facts: [
        {
          kind: "state",
          label: entry.status === "ERROR" ? "Failed" : "Succeeded",
          tone: entry.status === "ERROR" ? "unavailable" : "healthy",
        },
        { kind: "text", label: "", at: entry.startedAt, seconds: true },
      ],
      tiles: [
        { label: "Duration", value: duration(entry.elapsedMs) },
        ...(entry.status === "SUCCESS"
          ? [{ label: "Rows", value: entry.rows.toLocaleString("en-US") }]
          : []),
      ],
    };
  },
});

export const queryHealth = defineResource({
  id: "query-health",
  query: (_input: undefined, ctx: Ctx) => {
    const entries = ctx.stores.get(queryHistoryStore).get().entries;
    const failures = entries.filter((entry) => entry.status === "ERROR").length;
    return failures
      ? {
          tone: "unavailable",
          title: `${failures} failed ${failures === 1 ? "query" : "queries"} in recent history`,
          message: "Review the latest 100 statements run through DSUI.",
        }
      : {
          tone: "info",
          title: "No query has failed",
          message: "Every statement in the recent DSUI history succeeded.",
        };
  },
  refresh: poll("10s"),
});

/** Live pressure and the query summary shown on the instance overview. */
export const queryOverview = defineResource({
  id: "query-overview",
  query: async (_input: undefined, ctx: Ctx) => {
    const entries = ctx.stores.get(queryHistoryStore).get().entries;
    const failuresBySql = new Map<string, typeof entries>();
    for (const entry of entries.filter((item) => item.status === "ERROR")) {
      failuresBySql.set(entry.sql, [
        ...(failuresBySql.get(entry.sql) ?? []),
        entry,
      ]);
    }
    const failures = [...failuresBySql.values()]
      .map((runs) => {
        const latest = runs[0];
        if (!latest) return undefined;
        return {
          id: latest.id,
          title: latest.message?.split("\n")[0] ?? "Query failed",
          cause: latest.message?.split("\n")[0] ?? "The query failed.",
          detail: `${latest.startedAt} · ${latest.sql.replace(/\s+/g, " ").slice(0, 100)}`,
          streak: runs.length,
        };
      })
      .filter((entry) => entry !== undefined);
    const seen = new Set<string>();
    const slowest = entries
      .filter((entry) => entry.status === "SUCCESS")
      .sort((a, b) => b.elapsedMs - a.elapsedMs)
      .filter((entry) => {
        if (seen.has(entry.sql)) return false;
        seen.add(entry.sql);
        return true;
      })
      .slice(0, 5)
      .map((entry) => ({
        ...entry,
        elapsed: `${entry.elapsedMs} ms`,
        query: entry.sql.replace(/\s+/g, " "),
      }));
    const [memory, databases, temporary, limitSetting] = await Promise.all([
      ctx.client.execute(`
        SELECT
          coalesce(sum(memory_usage_bytes), 0) AS used,
          coalesce(sum(memory_usage_bytes + temporary_storage_bytes), 0) AS total
        FROM duckdb_memory()
      `),
      ctx.client.databaseSize(),
      ctx.client.execute(
        `SELECT coalesce(sum(size), 0) AS bytes FROM duckdb_temporary_files()`,
      ),
      ctx.client
        .execute("SELECT current_setting('memory_limit') AS memory_limit")
        .catch(() => ({ rows: [] as Record<string, unknown>[] })),
    ]);
    const databaseRows = databases.rows;
    const memoryLimit = String(
      databaseRows[0]?.memory_limit ??
        limitSetting.rows[0]?.memory_limit ??
        "Unknown",
    );
    const onDiskBytes = databaseRows.reduce(
      (total, row) =>
        total + Number(row.total_blocks ?? 0) * Number(row.block_size ?? 0),
      0,
    );
    const memoryBytes = Number(memory.rows[0]?.used ?? 0);
    const spillBytes = Number(temporary.rows[0]?.bytes ?? 0);
    const memoryLimitBytes = byteValue(memoryLimit);
    const walBytes = databaseRows.reduce(
      (total, row) => total + byteValue(String(row.wal_size ?? "0 bytes")),
      0,
    );
    return {
      failureCount: failures.length,
      failures,
      slowest,
      memory: memoryBytes,
      memoryLimit,
      memoryLimitLabel: `of ${memoryLimit}`,
      memoryShare: memoryLimitBytes > 0 ? memoryBytes / memoryLimitBytes : 0,
      onDisk: onDiskBytes,
      walLabel: walBytes ? `${bytes(walBytes)} in the WAL` : "WAL is empty",
      spilled: spillBytes,
      hasFailures: failures.length > 0,
      healthTitle: failures.length
        ? `${failures.length} failed ${failures.length === 1 ? "query" : "queries"}`
        : "No query has failed",
      healthMessage: failures.length
        ? "Review the recent statements run through this DSUI connection."
        : "Every statement run through this DSUI connection succeeded.",
    };
  },
  refresh: poll("2s"),
});

export const queryFailureCards = defineResource({
  id: "query-failure-cards",
  query: (_input: undefined, ctx: Ctx): FailureCardsData => {
    const entries = ctx.stores.get(queryHistoryStore).get().entries;
    const failed = entries.filter((entry) => entry.status === "ERROR");
    const bySql = new Map<string, typeof failed>();
    for (const entry of failed)
      bySql.set(entry.sql, [...(bySql.get(entry.sql) ?? []), entry]);
    const items = [...bySql.values()].map((runs) => {
      const latest = runs[0];
      if (!latest) throw new Error("A grouped failure has no latest run");
      const firstLine = latest.message?.split("\n")[0] ?? "Query failed";
      const parsed = /^([^:]+Error):\s*(.*)$/.exec(firstLine);
      return {
        id: latest.id,
        title: parsed?.[1] ?? "Query failed",
        streak: runs.length,
        cause: parsed?.[2] || firstLine,
        detail: latest.sql.replace(/\s+/g, " ").slice(0, 90),
        at: latest.startedAt,
        path: `/activity/${latest.id}`,
        log: (latest.message ?? "Query failed").split("\n"),
        history: [],
        record: { id: latest.id },
      };
    });
    return {
      title: "Failed queries",
      total: items.length,
      items: items.slice(0, 3),
      all: { label: "Show every failed run", path: "/activity?status=ERROR" },
      calm: {
        title: "No query has failed",
        text: "Every statement run through this DSUI connection succeeded.",
        action: { label: "See queries", path: "/activity" },
      },
    };
  },
  refresh: poll("10s"),
});

export const slowestQueries = defineResource({
  id: "slowest-queries",
  input: pageInput,
  query: (
    { limit, offset, search },
    ctx: Ctx,
  ): Page<Record<string, unknown>> => {
    const entries = ctx.stores
      .get(queryHistoryStore)
      .get()
      .entries.filter(
        (entry) =>
          entry.status === "SUCCESS" &&
          (!search ||
            entry.sql.toLocaleLowerCase().includes(search.toLocaleLowerCase())),
      );
    const distinct = entries
      .sort((a, b) => b.elapsedMs - a.elapsedMs)
      .filter(
        (entry, index, all) =>
          all.findIndex((item) => item.sql === entry.sql) === index,
      );
    return {
      items: distinct.slice(offset, offset + limit).map((entry) => ({
        ...entry,
        elapsed: `${entry.elapsedMs} ms`,
        query: entry.sql.replace(/\s+/g, " "),
      })),
      total: distinct.length,
    };
  },
});

export const slowestQuerySummary = defineResource({
  id: "slowest-query-summary",
  query: (_input: undefined, ctx: Ctx) => {
    const entries = ctx.stores
      .get(queryHistoryStore)
      .get()
      .entries.filter((item) => item.status === "SUCCESS")
      .sort((a, b) => b.elapsedMs - a.elapsedMs);
    const unique = entries
      .filter(
        (item, index) =>
          entries.findIndex((other) => other.sql === item.sql) === index,
      )
      .slice(0, 5);
    const maximum = Math.max(1, ...unique.map((entry) => entry.elapsedMs));
    return {
      empty: "No queries yet.",
      items: unique.map((entry) => ({
        key: entry.id,
        title: entry.sql.replace(/\s+/g, " "),
        mono: true,
        at: entry.startedAt,
        path: `/activity/${entry.id}`,
        figure: {
          text: duration(entry.elapsedMs),
          share: entry.elapsedMs / maximum,
        },
      })),
    };
  },
  refresh: poll("10s"),
});
