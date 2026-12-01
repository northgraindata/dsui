import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import { bytes, compactCount, millis } from "../format.js";

export const replicationReplicas = defineResource({
  id: "replication-replicas",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const { replicas } = await ctx.client.q.listReplication();
    return replicas.map((r) => ({
      ...r,
      stateTone: r.state === "streaming" ? "healthy" : "warning",
      behindLabel: bytes(r.behind),
      lagLabel: millis(r.replayMs),
    }));
  },
});

export const replicationSlots = defineResource({
  id: "replication-slots",
  refresh: { kind: "poll", intervalMs: 10_000 },
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const { slots } = await ctx.client.q.listReplication();
    return slots.map((s) => ({
      ...s,
      consumerLabel: s.active ? "Connected" : "None",
      consumerTone: s.active ? "healthy" : "unavailable",
      retainedLabel: bytes(s.retained),
      canDrop: !s.active,
    }));
  },
});

export const replicationArchiver = defineResource({
  id: "replication-archiver",
  refresh: { kind: "poll", intervalMs: 15_000 },
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const { archiver } = await ctx.client.q.listReplication();
    return {
      tiles: [
        {
          label: "WAL segments archived",
          value: compactCount(archiver.archived),
        },
        {
          label: "Archive failures",
          value: archiver.failed.toLocaleString("en-US"),
        },
      ],
    };
  },
});

export const storageSummary = defineResource({
  id: "storage-summary",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const storage = await ctx.client.q.listStorage();
    const totalBytes = storage.databases.reduce((sum, d) => sum + d.size, 0);
    return {
      tiles: [
        { label: "All databases", value: bytes(totalBytes) },
        {
          label: "Write-ahead log",
          value:
            storage.walBytes === null ? "Restricted" : bytes(storage.walBytes),
        },
      ],
    };
  },
});

export const storageDatabases = defineResource({
  id: "storage-databases",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const storage = await ctx.client.q.listStorage();
    return storage.databases.map((d) => ({
      ...d,
      sizeLabel: bytes(d.size),
    }));
  },
});

export const storageLargest = defineResource({
  id: "storage-largest",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const objects = await ctx.client.q.listCatalogObjects();
    return objects
      .filter((o) => o.size !== null && o.size > 0)
      .sort((a, b) => (b.size ?? 0) - (a.size ?? 0))
      .slice(0, 8)
      .map((o) => ({
        ...o,
        location: `${o.database}.${o.schema}`,
        sizeLabel: bytes(o.size ?? 0),
      }));
  },
});

export const storageUnusedIndexes = defineResource({
  id: "storage-unused-indexes",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const storage = await ctx.client.q.listStorage();
    const [db] = storage.databases;
    return storage.unusedIndexes.map((idx) => ({
      ...idx,
      database: db?.name ?? "postgres",
      location: `${idx.schema}.${idx.table}`,
      sizeLabel: bytes(idx.size),
    }));
  },
});

export const accessRoles = defineResource({
  id: "access-roles",
  query: async (_input: undefined, ctx: PostgreSQLContext) => {
    const roles = await ctx.client.q.listRoles();
    return roles.map((r) => ({
      ...r,
      roleKind: r.login ? "Can sign in" : "Group role",
      attributesLabel: r.attributes.join(", ") || "—",
      memberLabel: r.member.join(", ") || "—",
      limitLabel: r.limit < 0 ? "None" : String(r.limit),
    }));
  },
});

const extensionInput = pageInput.extend({
  state: z.enum(["", "Installed", "Available"]).default(""),
});

export const extensionsPageItems = defineResource({
  id: "extensions-page-items",
  input: extensionInput,
  query: async (
    { limit, offset, search, state },
    ctx: PostgreSQLContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const [all, info] = await Promise.all([
      ctx.client.q.listExtensions(),
      ctx.client.serverInfo(),
    ]);
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((item) => {
      const itemState = item.installed ? "Installed" : "Available";
      if (state && itemState !== state) return false;
      if (
        needle &&
        !`${item.name} ${item.description}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        name: item.name,
        description: item.description,
        status: item.installed ? "Installed" : "Available",
        statusLabel: item.installed ? "Installed" : "Available",
        statusTone: item.installed ? "healthy" : "muted",
        version: item.installed ?? "",
        database: item.installed ? info.currentDatabase : "",
        canCreate: !item.installed,
        canDrop: Boolean(item.installed) && item.name !== "plpgsql",
      })),
      total: filtered.length,
      supports: ["state"],
    };
  },
});

const settingsInput = pageInput.extend({
  category: z.string().default(""),
});

export const settingsPageItems = defineResource({
  id: "settings-page-items",
  input: settingsInput,
  query: async (
    { limit, offset, search, category },
    ctx: PostgreSQLContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const all = await ctx.client.q.listSettings();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((item) => {
      if (category && item.category !== category) return false;
      if (
        needle &&
        !`${item.name} ${item.description} ${item.category}`
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((item) => ({
        ...item,
        displayValue: item.unit ? `${item.value} ${item.unit}` : item.value,
      })),
      total: filtered.length,
      choices: {
        category: [...new Set(all.map((item) => item.category))].sort(),
      },
      supports: ["category"],
    };
  },
});

// Retained for compatibility with serverInfo checks.
export const serverInfo = defineResource({
  id: "server-info",
  query: (_input: undefined, ctx: PostgreSQLContext) => ctx.client.serverInfo(),
});
