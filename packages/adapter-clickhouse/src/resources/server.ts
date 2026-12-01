import {
  defineResource,
  type Page,
  pageInput,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { ClickHouseContext } from "../context.js";
import { bytes } from "../format.js";
import { createClickHouseQueries } from "../queries.js";

export const storageDisks = defineResource({
  id: "storage-disks",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { disks } = await q.serverMetrics();
    return disks.map((d) => {
      const used = d.total > 0 ? (d.total - d.free) / d.total : 0;
      return {
        ...d,
        usedLabel: d.total > 0 ? `${Math.round(used * 100)}%` : "No limit",
        freeLabel:
          d.total > 0 ? `${bytes(d.free)} free of ${bytes(d.total)}` : d.path,
      };
    });
  },
});

export const storageByDatabase = defineResource({
  id: "storage-by-database",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const tables = await q.listCatalogTables();
    const byDb = new Map<string, { tables: number; size: number }>();
    for (const t of tables) {
      const cur = byDb.get(t.database) ?? { tables: 0, size: 0 };
      cur.tables += 1;
      cur.size += t.compressed;
      byDb.set(t.database, cur);
    }
    return [...byDb.entries()]
      .map(([name, info]) => ({
        name,
        tablesLabel: `${info.tables} ${info.tables === 1 ? "table" : "tables"}`,
        size: info.size,
        sizeLabel: bytes(info.size),
      }))
      .sort((a, b) => b.size - a.size);
  },
});

export const storageLargest = defineResource({
  id: "storage-largest",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const tables = await q.listCatalogTables();
    return tables
      .filter((t) => t.compressed > 0)
      .sort((a, b) => b.compressed - a.compressed)
      .slice(0, 8)
      .map((t) => ({
        database: t.database,
        name: t.name,
        engine: t.engine,
        sizeLabel: bytes(t.compressed),
      }));
  },
});

export const storageBackups = defineResource({
  id: "storage-backups",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { backups } = await q.listBackupsAndDetached();
    return backups.map((b) => ({
      ...b,
      sizeLabel: bytes(b.size),
      stateTone: b.status === "BACKUP_FAILED" ? "unavailable" : "healthy",
    }));
  },
});

export const storageDetached = defineResource({
  id: "storage-detached",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { detached } = await q.listBackupsAndDetached();
    return detached.map((d) => ({
      ...d,
      tableName: `${d.database}.${d.table}`,
      sizeLabel: bytes(d.bytes),
    }));
  },
});

export const accessUsers = defineResource({
  id: "access-users",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { users } = await q.listAccess();
    return users.map((u) => ({
      ...u,
      rolesLabel: u.roles.join(", ") || "None",
    }));
  },
});

export const accessRoles = defineResource({
  id: "access-roles",
  query: async (_input: undefined, ctx: ClickHouseContext) => {
    const q = createClickHouseQueries(ctx.client);
    const { roles } = await q.listAccess();
    return roles;
  },
});

const settingsInput = pageInput.extend({
  changed: z.enum(["", "changed"]).default(""),
});

export const settingsPageItems = defineResource({
  id: "settings-page-items",
  input: settingsInput,
  query: async (
    { limit, offset, search, changed },
    ctx: ClickHouseContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const q = createClickHouseQueries(ctx.client);
    const all = await q.listSettings();
    const needle = search.trim().toLowerCase();
    const filtered = all.filter((s) => {
      if (changed === "changed" && !s.changed) return false;
      if (
        needle &&
        !`${s.name} ${s.description}`.toLowerCase().includes(needle)
      ) {
        return false;
      }
      return true;
    });
    return {
      items: filtered.slice(offset, offset + limit).map((s) => ({
        ...s,
        tags: s.changed ? ["Changed"] : [],
      })),
      total: filtered.length,
      supports: ["changed"],
    };
  },
});
