import {
  defineResource,
  type Page,
  pageInput,
  poll,
} from "@northgraindata/dsui-adapter-sdk";
import type { DuckDbContext } from "../context.js";

export function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(1)} ${units[unit]}`;
}

export function byteValue(value: string): number {
  const match = /([\d.]+)\s*(bytes?|KiB|MiB|GiB|TiB)/i.exec(value);
  if (!match) return 0;
  const unit = match[2]?.toLocaleLowerCase();
  const factor =
    unit === "kib"
      ? 1024
      : unit === "mib"
        ? 1024 ** 2
        : unit === "gib"
          ? 1024 ** 3
          : unit === "tib"
            ? 1024 ** 4
            : 1;
  return Number(match[1]) * factor;
}

export const memoryUsage = defineResource({
  id: "memory-usage",
  input: pageInput,
  query: async (
    { limit, offset, search },
    ctx: DuckDbContext,
  ): Promise<Page<Record<string, unknown>>> => {
    const memory = await ctx.client.execute(
      "SELECT tag, memory_usage_bytes, temporary_storage_bytes FROM duckdb_memory()",
    );
    const items = memory.rows
      .map((row) => {
        const used = Number(row.memory_usage_bytes ?? 0);
        const temporary = Number(row.temporary_storage_bytes ?? 0);
        return {
          tag: String(row.tag ?? "Unknown")
            .replaceAll("_", " ")
            .toLocaleLowerCase(),
          used,
          usedLabel: bytes(used),
          temporary,
          temporaryLabel: bytes(temporary),
        };
      })
      .filter((row) => row.used > 0 || row.temporary > 0)
      .filter((row) => !search || row.tag.includes(search.toLocaleLowerCase()));
    return {
      items: items.slice(offset, offset + limit),
      total: items.length,
      supports: ["search"],
    };
  },
  refresh: poll("10s"),
});

export const memorySummary = defineResource({
  id: "memory-summary",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const [memory, settings] = await Promise.all([
      ctx.client.execute("SELECT tag, memory_usage_bytes FROM duckdb_memory()"),
      ctx.client.execute(
        "SELECT current_setting('memory_limit') AS memory_limit",
      ),
    ]);
    const items = memory.rows
      .map((row) => {
        const value = Number(row.memory_usage_bytes ?? 0);
        const name = String(row.tag ?? "Unknown")
          .replaceAll("_", " ")
          .toLowerCase();
        return {
          label: name.charAt(0).toUpperCase() + name.slice(1),
          value,
          valueLabel: bytes(value),
        };
      })
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value);
    const used = items.reduce((sum, item) => sum + item.value, 0);
    const limit = String(settings.rows[0]?.memory_limit ?? "Unknown");
    const limitBytes = byteValue(limit);
    return {
      used,
      title: "Memory",
      limit: limitBytes,
      usedLabel: bytes(used),
      limitLabel: limit,
      items,
      memoryLimit: limit,
      meter: {
        segments: [
          { label: "Used", value: used, tone: "info" },
          {
            label: "Available",
            value: Math.max(0, limitBytes - used),
            tone: "muted",
          },
        ],
        footer: `${bytes(used)} of ${limit}`,
      },
    };
  },
  refresh: poll("2s"),
});

export const temporaryFiles = defineResource({
  id: "temporary-files",
  input: pageInput,
  query: async (
    { limit, offset, search },
    ctx: DuckDbContext,
  ): Promise<Record<string, unknown>[]> => {
    const result = await ctx.client.execute(
      "SELECT path, size FROM duckdb_temporary_files() ORDER BY size DESC",
    );
    const items = result.rows
      .map((row) => ({
        path: String(row.path ?? ""),
        size: Number(row.size ?? 0),
        sizeLabel: bytes(Number(row.size ?? 0)),
      }))
      .filter(
        (row) =>
          !search ||
          row.path.toLocaleLowerCase().includes(search.toLocaleLowerCase()),
      );
    return items.slice(offset, offset + limit);
  },
  refresh: poll("10s"),
});

export const temporaryFilesPresent = defineResource({
  id: "temporary-files-present",
  query: async (_input: undefined, ctx: DuckDbContext) => {
    const result = await ctx.client.execute(
      "SELECT 1 FROM duckdb_temporary_files() LIMIT 1",
    );
    return result.rows.length ? [{ present: true }] : [];
  },
  refresh: poll("10s"),
});
