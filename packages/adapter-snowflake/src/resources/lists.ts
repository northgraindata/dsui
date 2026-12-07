import {
  defineResource,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { SnowflakeContext } from "../context.js";

function oneLine(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

function queryTone(status: string): string {
  if (status === "SUCCESS") return "healthy";
  if (
    status === "FAILED_WITH_ERROR" ||
    status === "FAIL" ||
    status === "FAILED_WITH_INCIDENT"
  )
    return "unavailable";
  if (status === "QUEUED") return "warning";
  return "info";
}

function queryLabel(status: string): string {
  if (status === "SUCCESS") return "Succeeded";
  if (status === "RUNNING") return "Running";
  if (status === "QUEUED") return "Queued";
  if (status.startsWith("FAIL")) return "Failed";
  return status;
}

export const queriesPage = defineResource({
  id: "queries-page",
  input: pageInput.extend({
    show: z.string().default(""),
    user: z.string().default(""),
    warehouse: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, show, user, warehouse },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listQueryHistory(250);
    const needle = search.trim().toLowerCase();
    const isLive = (s: string) => s === "RUNNING" || s === "QUEUED";
    const isFailed = (s: string) => s.startsWith("FAIL");

    const filtered = all.filter((q) => {
      if (show === "running" && !isLive(q.status)) return false;
      if (show === "failed" && !isFailed(q.status)) return false;
      if (user && q.user !== user) return false;
      if (warehouse && q.warehouse !== warehouse) return false;
      if (needle && !`${q.queryId} ${q.text}`.toLowerCase().includes(needle)) {
        return false;
      }
      return true;
    });

    const runningCount = all.filter((q) => isLive(q.status)).length;
    const failedCount = all.filter((q) => isFailed(q.status)).length;

    return {
      items: filtered.slice(offset, offset + limit).map((q) => ({
        id: q.queryId,
        startedAt: q.startedAt,
        sql: oneLine(q.text),
        detail: q.errorMessage
          ? q.errorMessage.split("\n").pop()
          : q.status === "QUEUED"
            ? "Waiting for the warehouse"
            : null,
        user: q.user ?? "—",
        warehouse: q.warehouse ?? "—",
        duration: q.elapsed || "—",
        bytesScanned: q.bytesScanned,
        status: queryLabel(q.status),
        statusTone: queryTone(q.status),
        canCancel: q.canCancel === 1,
      })),
      total: filtered.length,
      counts: {
        show: {
          running: runningCount,
          failed: failedCount,
        },
      },
      choices: {
        user: [
          ...new Set(
            all.map((q) => q.user).filter((u): u is string => Boolean(u)),
          ),
        ].sort(),
        warehouse: [
          ...new Set(
            all.map((q) => q.warehouse).filter((w): w is string => Boolean(w)),
          ),
        ].sort(),
      },
      supports: ["show", "user", "warehouse"],
    };
  },
  refresh: poll("5s"),
});

export const catalogPage = defineResource({
  id: "catalog-page",
  input: pageInput.extend({
    database: z.string().default(""),
    schema: z.string().default(""),
    kind: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, database, schema, kind },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const dbs = await ctx.client.listDatabases();
    const activeDb =
      database ||
      ctx.config.database ||
      dbs.find(
        (d) => d.name !== "SNOWFLAKE" && d.name !== "SNOWFLAKE_SAMPLE_DATA",
      )?.name ||
      dbs[0]?.name ||
      "";
    if (!activeDb) {
      return { items: [], total: 0, choices: {}, supports: [] };
    }

    const schemaList = await ctx.client.listSchemas(activeDb);
    const targetSchemas = schema
      ? schemaList.filter((s) => s.name === schema)
      : schemaList.filter((s) => s.name !== "INFORMATION_SCHEMA").slice(0, 10);

    const allRelations = (
      await Promise.all(
        targetSchemas.map((s) =>
          ctx.client.listRelations(activeDb, s.name).catch(() => []),
        ),
      )
    ).flat();

    const needle = search.trim().toLowerCase();
    const filtered = allRelations.filter((r) => {
      if (kind && r.kind !== kind) return false;
      if (
        needle &&
        !`${r.database}.${r.schema}.${r.name}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((r) => ({
        id: `${r.database}.${r.schema}.${r.name}`,
        database: r.database,
        schema: r.schema,
        name: r.name,
        kind: r.kind,
        rowCount: r.rowCount,
      })),
      total: filtered.length,
      choices: {
        database: dbs.map((d) => d.name),
        schema: schemaList
          .map((s) => s.name)
          .filter((name) => name !== "INFORMATION_SCHEMA"),
        kind: [...new Set(allRelations.map((r) => r.kind))].sort(),
      },
      supports: ["database", "schema", "kind"],
    };
  },
  refresh: poll("30s"),
});

export const copyHistoryPage = defineResource({
  id: "copy-history-page",
  input: pageInput.extend({
    show: z.string().default(""),
    table: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, show, table },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listCopyHistory();
    const needle = search.trim().toLowerCase();
    const failedCount = all.filter((i) => i.status !== "Loaded").length;

    const filtered = all.filter((item) => {
      if (show === "failed" && item.status === "Loaded") return false;
      if (table && item.table !== table) return false;
      if (needle && !item.file.toLowerCase().includes(needle)) return false;
      return true;
    });

    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        id: item.table || item.id,
        at: item.at,
        file: item.file,
        error: item.error,
        table: item.table,
        source: item.pipe
          ? (item.pipe.split(".").pop() ?? item.pipe)
          : "COPY INTO",
        rows: item.rows || null,
        status: item.status,
        statusTone: item.status === "Loaded" ? "healthy" : "unavailable",
      })),
      total: filtered.length,
      counts: { show: { failed: failedCount } },
      choices: {
        table: [...new Set(all.map((i) => i.table).filter(Boolean))].sort(),
      },
      supports: ["show", "table"],
    };
  },
  refresh: poll("15s"),
});

export const pipesList = defineResource({
  id: "pipes-list",
  query: async (_, ctx: SnowflakeContext) => {
    const pipes = await ctx.client.listPipes();
    return pipes
      .sort((a, b) => {
        const aErr = a.state !== "RUNNING" && a.state !== "PAUSED" ? 0 : 1;
        const bErr = b.state !== "RUNNING" && b.state !== "PAUSED" ? 0 : 1;
        return aErr - bErr || a.key.localeCompare(b.key);
      })
      .map((p) => ({
        ...p,
        id: p.table || p.key,
        source: `From @${p.stage || "?"} into ${p.table || "?"}`,
        stateLabel:
          p.state === "RUNNING"
            ? "Running"
            : p.state === "PAUSED"
              ? "Paused"
              : p.state.toLowerCase().replaceAll("_", " "),
        stateTone:
          p.state === "RUNNING"
            ? "healthy"
            : p.state === "PAUSED"
              ? "muted"
              : "unavailable",
        canResume: p.state === "PAUSED",
        canPause: p.state !== "PAUSED",
      }));
  },
  refresh: poll("15s"),
});

export const tasksPage = defineResource({
  id: "tasks-page",
  input: pageInput.extend({ graph: z.string().default("") }),
  query: async (
    { limit, offset, search, graph },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listTasks();
    const needle = search.trim().toLowerCase();
    const filtered = all
      .filter((t) => {
        if (graph && t.graph !== graph) return false;
        if (needle && !t.key.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort((a, b) => {
        const aNeed = a.suspendedByFailures || a.result === "FAILED" ? 0 : 1;
        const bNeed = b.suspendedByFailures || b.result === "FAILED" ? 0 : 1;
        return aNeed - bNeed || a.key.localeCompare(b.key);
      });

    return {
      items: filtered.slice(offset, offset + limit).map((t) => ({
        id: encodeURIComponent(t.key),
        key: t.key,
        name: t.name,
        detail: `${t.schema} · ${
          t.deps.length
            ? `After ${t.deps.map((d) => d.split(".").pop()).join(", ")}`
            : (t.schedule?.replace("USING CRON ", "") ?? "")
        }`,
        error: t.error,
        state: t.suspendedByFailures
          ? "Suspended after failures"
          : t.state === "started"
            ? t.result === "FAILED"
              ? "Failed"
              : "Scheduled"
            : "Suspended",
        stateTone:
          t.suspendedByFailures || t.result === "FAILED"
            ? "unavailable"
            : t.state === "started"
              ? "healthy"
              : "muted",
        last: t.last,
        canResume: t.state !== "started",
        canSuspend: t.state === "started",
        history: t.history.map((r) => ({
          tone:
            r === "FAILED"
              ? "unavailable"
              : r === "SKIPPED"
                ? "muted"
                : "healthy",
          label: r,
        })),
      })),
      total: filtered.length,
      choices: {
        graph: [...new Set(all.map((t) => t.graph).filter(Boolean))].sort(),
      },
      supports: ["graph"],
    };
  },
  refresh: poll("15s"),
});

export const taskDetail = defineResource({
  id: "task-detail",
  input: z.object({ key: z.string().min(1) }),
  query: async ({ key }, ctx: SnowflakeContext) => {
    const decoded = decodeURIComponent(key);
    const all = await ctx.client.listTasks();
    const task = all.find((t) => t.key === decoded);
    if (!task) throw new Error(`Task ${decoded} was not found.`);
    const members = all.filter((t) => t.graph === task.graph);
    return {
      ...task,
      stateLabel: task.suspendedByFailures
        ? "Suspended after failures"
        : task.state === "started"
          ? task.result === "FAILED"
            ? "Failed"
            : "Scheduled"
          : "Suspended",
      stateTone:
        task.suspendedByFailures || task.result === "FAILED"
          ? "unavailable"
          : task.state === "started"
            ? "healthy"
            : "muted",
      triggerLabel: task.deps.length ? "Runs after" : "Schedule",
      triggerValue: task.deps.length
        ? task.deps.map((d) => d.split(".").pop()).join(", ")
        : (task.schedule?.replace("USING CRON ", "") ?? "Manual"),
      canResume: task.state !== "started",
      canSuspend: task.state === "started",
      graphNodes: members.map((m) => ({
        id: m.key,
        name: m.name,
        group: m.graph,
        deps: m.deps,
        status: m.result,
        tone:
          m.suspendedByFailures || m.result === "FAILED"
            ? "unavailable"
            : m.state === "started"
              ? "healthy"
              : "muted",
        warehouse: m.warehouse,
      })),
    };
  },
  refresh: poll("15s"),
});

export const taskSql = defineResource({
  id: "task-sql",
  input: z.object({ key: z.string().min(1) }),
  query: async ({ key }, ctx: SnowflakeContext) => {
    const decoded = decodeURIComponent(key);
    const all = await ctx.client.listTasks();
    const task = all.find((t) => t.key === decoded);
    return task ? [{ sql: task.sql }] : [];
  },
});

export const dynamicTablesList = defineResource({
  id: "dynamic-tables-list",
  query: async (_, ctx: SnowflakeContext) => {
    const items = await ctx.client.listDynamicTables();
    return items.map((dt) => ({
      ...dt,
      id: encodeURIComponent(dt.key),
      detail: `${dt.database}.${dt.schema} · target lag ${dt.targetLag}`,
      stateLabel:
        dt.state === "SUCCEEDED"
          ? "Succeeded"
          : dt.state === "UPSTREAM_FAILED"
            ? "Upstream failed"
            : "Failed",
      stateTone: dt.state === "SUCCEEDED" ? "healthy" : "unavailable",
      history: dt.history.map((ok) => ({
        tone: ok ? "healthy" : "unavailable",
        label: ok ? "Succeeded" : "Failed",
      })),
    }));
  },
  refresh: poll("15s"),
});

export const warehousesPage = defineResource({
  id: "warehouses-page",
  input: pageInput.extend({ size: z.string().default("") }),
  query: async (
    { limit, offset, search, size },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listWarehouses();
    const needle = search.trim().toLowerCase();
    const filtered = all
      .filter((w) => {
        if (size && w.size !== size) return false;
        if (needle && !w.name.toLowerCase().includes(needle)) return false;
        return true;
      })
      .sort(
        (a, b) =>
          (b.queued ?? 0) - (a.queued ?? 0) ||
          Number(a.state === "SUSPENDED") - Number(b.state === "SUSPENDED") ||
          a.name.localeCompare(b.name),
      );

    return {
      items: filtered.slice(offset, offset + limit).map((w) => {
        const queued = w.queued ?? 0;
        const suspended = w.state === "SUSPENDED";
        return {
          name: w.name,
          detail: `${w.size ?? "—"}${(w.maxClusters ?? 1) > 1 ? ` · up to ${w.maxClusters} clusters` : ""}`,
          state: queued ? "Queueing" : suspended ? "Suspended" : "Running",
          stateTone: queued ? "warning" : suspended ? "muted" : "healthy",
          running: w.running || "—",
          queued: queued || "—",
          autoSuspend: w.autoSuspend
            ? `${Math.round(w.autoSuspend / 60)}m`
            : "Never",
          canResume: suspended,
          canSuspend: !suspended,
        };
      }),
      total: filtered.length,
      choices: {
        size: [
          ...new Set(
            all.map((w) => w.size).filter((s): s is string => Boolean(s)),
          ),
        ],
      },
      supports: ["size"],
    };
  },
  refresh: poll("5s"),
});

export const computePoolsList = defineResource({
  id: "compute-pools-list",
  query: async (_, ctx: SnowflakeContext) => {
    const pools = await ctx.client.listComputePools();
    return pools.map((p) => ({
      ...p,
      nodes: `${p.activeNodes} active, ${p.idleNodes} idle`,
      limits: `${p.minNodes} to ${p.maxNodes} allowed`,
      stateLabel:
        p.state === "ACTIVE"
          ? "Active"
          : p.state === "RESIZING"
            ? "Resizing"
            : "Suspended",
      stateTone:
        p.state === "ACTIVE"
          ? "healthy"
          : p.state === "RESIZING"
            ? "info"
            : "muted",
      autoSuspendLabel: p.autoSuspend ? `${p.autoSuspend}s` : "Never",
      canResume: p.state === "SUSPENDED",
      canSuspend: p.state !== "SUSPENDED",
    }));
  },
  refresh: poll("15s"),
});

export const resourceMonitorsList = defineResource({
  id: "resource-monitors-list",
  query: async (_, ctx: SnowflakeContext) => {
    const monitors = await ctx.client.listResourceMonitors();
    return monitors.map((m) => {
      const share = m.quota > 0 ? m.used / m.quota : 0;
      const triggers: string[] = [
        ...m.notifyAt.map((p) => `At ${p}%: notify`),
        ...(m.suspendAt ? [`At ${m.suspendAt}%: suspend`] : []),
        ...(m.suspendImmediateAt
          ? [`At ${m.suspendImmediateAt}%: suspend and cancel`]
          : []),
      ];
      return {
        ...m,
        scope: m.warehouses.join(", ") || "—",
        usageLabel: `${m.used.toLocaleString("en")} of ${m.quota.toLocaleString("en")} · ${m.frequency.toLowerCase()}`,
        share,
        tone: share > 0.9 ? "warning" : "info",
        triggers: triggers.join(" · ") || "—",
      };
    });
  },
  refresh: poll("30s"),
});

export const usersPage = defineResource({
  id: "users-page",
  input: pageInput.extend({
    role: z.string().default(""),
    kind: z.string().default(""),
  }),
  query: async (
    { limit, offset, search, role, kind },
    ctx: SnowflakeContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.listUsers();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((u) => {
      if (role && u.role !== role) return false;
      if (kind && u.kind !== kind) return false;
      if (needle && !u.name.toLowerCase().includes(needle)) return false;
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((u) => ({
        name: u.name,
        kind: u.kind,
        role: u.role,
        mfa: u.mfa ? "Enrolled" : "Not enrolled",
        lastLogin: u.lastLogin,
        state: u.disabled ? "Disabled" : "Enabled",
        stateTone: u.disabled ? "muted" : "healthy",
      })),
      total: filtered.length,
      choices: {
        role: [...new Set(all.map((u) => u.role))].sort(),
        kind: ["Person", "Service"],
      },
      supports: ["role", "kind"],
    };
  },
  refresh: poll("60s"),
});

export const rolesList = defineResource({
  id: "roles-list",
  query: async (_, ctx: SnowflakeContext) => {
    return ctx.client.listRoles();
  },
  refresh: poll("60s"),
});

export const parametersList = defineResource({
  id: "parameters-list",
  query: async (_, ctx: SnowflakeContext) => {
    return ctx.client.listParameters();
  },
  refresh: poll("60s"),
});
