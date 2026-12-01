import { defineResource, z } from "@northgraindata/dsui-adapter-sdk";
import type { ClickHouseContext } from "../context.js";
import { bytes, millis } from "../format.js";
import { createClickHouseQueries } from "../queries.js";

export const mutationsList = defineResource({
  id: "mutations-list",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const items = await q.listMutations();
    return items.map((m) => ({
      ...m,
      tableName: `${m.database}.${m.table}`,
      stateTone: m.failReason ? "unavailable" : m.done ? "healthy" : "info",
      stateLabel: m.failReason ? "Failed" : m.done ? "Done" : "Running",
      partsLabel: m.done ? "Done" : `${m.partsLeft} left`,
    }));
  },
});

export const mutationDetail = defineResource({
  id: "mutation-detail",
  input: z.object({ id: z.string() }),
  query: async ({ id }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const items = await q.listMutations();
    const m = items.find((item) => item.id === id);
    if (!m) throw new Error(`Mutation ${id} not found.`);
    return {
      ...m,
      title: `Mutation ${m.id}`,
      tableName: `${m.database}.${m.table}`,
      stateTone: m.failReason ? "unavailable" : m.done ? "healthy" : "info",
      stateLabel: m.failReason ? "Failed" : m.done ? "Done" : "Running",
      tiles: [
        { label: "Table", value: `${m.database}.${m.table}` },
        { label: "Parts left", value: String(m.partsLeft) },
        {
          label: "Status",
          value: m.failReason ? "Failed" : m.done ? "Done" : "Running",
        },
      ],
    };
  },
});

export const mergesList = defineResource({
  id: "merges-list",
  refresh: { kind: "poll", intervalMs: 5_000 },
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const items = await q.listMerges();
    return items.map((m) => ({
      ...m,
      tableName: `${m.database}.${m.table}`,
      detail: `${m.parts} parts · ${bytes(m.size)} · ${bytes(m.memory)} memory · ${Math.round(m.progress * 100)}%`,
      elapsed: {
        since: m.startedAt,
        active: true,
        label: millis(m.elapsedMs),
      },
    }));
  },
});

export const clusterHosts = defineResource({
  id: "cluster-hosts",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { clusters } = await q.listClusterAndReplicas();
    return clusters.map((c) => ({
      ...c,
      shardLabel: `Shard ${c.shard}`,
      stateTone: c.errors > 0 ? "unavailable" : "healthy",
      stateLabel:
        c.errors > 0 ? `${c.errors} errors` : c.local ? "Local" : "OK",
    }));
  },
});

export const replicasList = defineResource({
  id: "replicas-list",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { replicas } = await q.listClusterAndReplicas();
    return replicas.map((r) => ({
      ...r,
      key: `${r.database}.${r.table}`,
      stateTone: r.readonly
        ? "unavailable"
        : r.delaySeconds > 300
          ? "warning"
          : "healthy",
      stateLabel: r.readonly
        ? "Read-only"
        : r.delaySeconds > 300
          ? "Behind"
          : "In sync",
      replicasLabel: `${r.active} / ${r.total}`,
      delayLabel: r.delaySeconds > 0 ? millis(r.delaySeconds * 1000) : "0 ms",
    }));
  },
});

export const replicaDetail = defineResource({
  id: "replica-detail",
  input: z.object({ table: z.string() }),
  query: async ({ table }, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { replicas } = await q.listClusterAndReplicas();
    const r = replicas.find(
      (item) => `${item.database}.${item.table}` === table,
    );
    if (!r) throw new Error(`Replica ${table} not found.`);
    return {
      ...r,
      title: table,
      tiles: [
        { label: "Active replicas", value: `${r.active} / ${r.total}` },
        { label: "Delay", value: millis(r.delaySeconds * 1000) },
        { label: "Queue", value: String(r.queueSize) },
        { label: "Role", value: r.leader ? "Leader" : "Follower" },
      ],
    };
  },
});
