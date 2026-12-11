/* Query groups, slot load, cost and what the connection is. */
import { defineResource, z } from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "../context.js";
import { dollars, queryCost, storageCost } from "../money.js";
import { ask, regional } from "../schema.js";
import { bytes, count, millis } from "../values.js";

const empty = z.object({});

export const queryGroups = defineResource({
  id: "query-groups",
  input: empty,
  query: async (_, ctx: BigQueryContext) => {
    const groups = new Map<
      string,
      { id: string; runs: number; ms: number; slot: number; billed: number }
    >();
    for (const job of (await ctx.client.jobs(500)).jobs) {
      const sql = job.configuration?.query?.query;
      if (!sql) continue;
      const stats = job.statistics;
      const group = groups.get(sql) ?? {
        // The newest run stands for the group.
        id: job.jobReference.jobId,
        runs: 0,
        ms: 0,
        slot: 0,
        billed: 0,
      };
      group.runs++;
      group.ms += Number(stats?.endTime ?? 0) - Number(stats?.startTime ?? 0);
      group.slot += Number(stats?.totalSlotMs ?? 0);
      group.billed += Number(stats?.query?.totalBytesBilled ?? 0);
      groups.set(sql, group);
    }
    return [...groups]
      .sort(([, a], [, b]) => b.slot - a.slot)
      .map(([sql, group]) => ({
        id: group.id,
        sql: sql.replace(/\s+/g, " "),
        runs: String(group.runs),
        average: millis(Math.max(0, group.ms / group.runs)),
        slot: millis(group.slot),
        billed: bytes(group.billed),
        cost: dollars(queryCost(group.billed)),
      }));
  },
});

export const slotLoad = defineResource({
  id: "slot-load",
  input: empty,
  query: async (_, ctx: BigQueryContext) =>
    (
      await ask(
        ctx,
        `SELECT TIMESTAMP_SECONDS(DIV(UNIX_SECONDS(period_start), 300) * 300) AS at, SUM(period_slot_ms) / 300000 AS slots
FROM ${regional(ctx, "JOBS_TIMELINE_BY_PROJECT")}
WHERE job_creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)
GROUP BY at
ORDER BY at`,
      )
    ).map((row) => ({
      time: Date.parse(String(row.at)),
      value: Math.round(Number(row.slots) * 10) / 10,
    })),
});

const usage = (ctx: BigQueryContext) =>
  ask(
    ctx,
    `SELECT CAST(DATE(creation_time) AS STRING) AS day, user_email, SUM(total_bytes_billed) AS billed, SUM(total_slot_ms) AS slot, COUNT(*) AS queries
FROM ${regional(ctx, "JOBS_BY_PROJECT")}
WHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
  AND job_type = 'QUERY' AND statement_type != 'SCRIPT'
GROUP BY day, user_email`,
  );

const total = (rows: Record<string, unknown>[], field: string) =>
  rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0);

export const costTiles = defineResource({
  id: "cost-tiles",
  input: empty,
  query: async (_, ctx: BigQueryContext) => {
    const rows = await usage(ctx);
    const billed = total(rows, "billed");
    return [
      {
        tiles: [
          { label: "Queries, 30 days", value: dollars(queryCost(billed)) },
          { label: "Billed", value: bytes(billed) },
          { label: "Slot time", value: millis(total(rows, "slot")) },
          { label: "Runs", value: count(total(rows, "queries")) },
        ],
      },
    ];
  },
});

export const costByDay = defineResource({
  id: "cost-by-day",
  input: empty,
  query: async (_, ctx: BigQueryContext) => {
    const days = new Map<string, number>();
    for (const row of await usage(ctx))
      days.set(
        String(row.day),
        (days.get(String(row.day)) ?? 0) + Number(row.billed ?? 0),
      );
    return [...days]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, billed]) => ({
        time: Date.parse(day),
        value: Math.round(queryCost(billed) * 100) / 100,
      }));
  },
});

export const costByUser = defineResource({
  id: "cost-by-user",
  input: empty,
  query: async (_, ctx: BigQueryContext) => {
    const users = new Map<string, Record<string, unknown>[]>();
    for (const row of await usage(ctx)) {
      const user = String(row.user_email);
      users.set(user, [...(users.get(user) ?? []), row]);
    }
    return [...users]
      .map(([user, rows]) => ({ user, billed: total(rows, "billed"), rows }))
      .sort((a, b) => b.billed - a.billed)
      .map(({ user, billed, rows }) => ({
        user,
        runs: count(total(rows, "queries")),
        billed: bytes(billed),
        cost: dollars(queryCost(billed)),
      }));
  },
});

export const storageByDataset = defineResource({
  id: "storage-by-dataset",
  input: empty,
  query: async (_, ctx: BigQueryContext) =>
    (
      await ask(
        ctx,
        `SELECT table_schema AS dataset, SUM(total_logical_bytes) AS logical, SUM(total_physical_bytes) AS physical
FROM ${regional(ctx, "TABLE_STORAGE_BY_PROJECT")}
WHERE NOT deleted
GROUP BY dataset
ORDER BY logical DESC`,
      )
    ).map((row) => ({
      dataset: row.dataset,
      logical: bytes(Number(row.logical)),
      physical: bytes(Number(row.physical)),
      cost: dollars(storageCost(Number(row.logical))),
    })),
});

export const settings = defineResource({
  id: "settings",
  input: empty,
  query: async (_, ctx: BigQueryContext) => ({
    project: ctx.config.projectId,
    location: ctx.config.location,
    signedInWith:
      ctx.config.method === "adc"
        ? "Application Default Credentials"
        : "Service account key",
    maximumBytesBilled: bytes(ctx.config.maximumBytesBilled),
    readOnly: ctx.config.readOnly ? "Yes" : "No",
  }),
});
