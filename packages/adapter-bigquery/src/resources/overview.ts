import {
  defineResource,
  type FailureCardsData,
  type HourlyBarsData,
  poll,
  type SummaryData,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { BigQueryContext } from "../context.js";
import { insights, jobRow } from "../resources.js";
import { ask, regional } from "../schema.js";
import { bytes, count, millis } from "../values.js";
import { history, schedules, transferId } from "./pipelines.js";

export const homeFailures = defineResource({
  id: "home-failures",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<FailureCardsData> => {
    const failing = (await schedules(ctx)).filter(
      ({ transfer, runs }) => !transfer.disabled && runs[0]?.state === "FAILED",
    );
    return {
      title: "Failing now",
      total: failing.length,
      items: failing.slice(0, 3).map(({ transfer, runs }) => {
        const cause = runs[0]?.errorStatus?.message ?? "The run failed";
        const good = runs.findIndex((run) => run.state !== "FAILED");
        return {
          id: transferId(transfer),
          title: transfer.displayName,
          streak: good === -1 ? runs.length : good,
          cause,
          detail: transfer.destinationDatasetId ?? "",
          at: runs[0]?.runTime,
          path: `/pipelines/${transferId(transfer)}`,
          log: [cause],
          history: history(runs),
          record: { id: transferId(transfer) },
        };
      }),
      all: { label: "See pipelines", path: "/pipelines" },
      calm: {
        title: "Nothing is failing",
        text: "Every scheduled query and transfer succeeded on its last run.",
        action: { label: "See pipelines", path: "/pipelines" },
      },
    };
  },
  refresh: poll("60s"),
});

const HOUR_MS = 3_600_000;

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Every query of the last day by hour; `jobs.list` stops at its page. */
const hourly = (ctx: BigQueryContext) =>
  ask(
    ctx,
    `SELECT TIMESTAMP_TRUNC(creation_time, HOUR) AS at, COUNTIF(error_result IS NULL) AS succeeded,
  COUNTIF(error_result IS NOT NULL) AS failed, SUM(total_bytes_processed) AS processed, SUM(total_bytes_billed) AS billed, SUM(total_slot_ms) AS slot
FROM ${regional(ctx, "JOBS_BY_PROJECT")}
WHERE creation_time > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)
  AND job_type = 'QUERY' AND statement_type != 'SCRIPT' AND state = 'DONE'
GROUP BY at
ORDER BY at`,
  );

export const homeHours = defineResource({
  id: "home-hours",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<HourlyBarsData> => {
    const found = new Map(
      (await hourly(ctx)).map((row) => [Date.parse(String(row.at)), row]),
    );
    const now = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
    return {
      // An hour without a query is a gap in the chart, not a missing bar.
      hours: Array.from({ length: 24 }, (_, index) => {
        const at = now - (23 - index) * HOUR_MS;
        const row = found.get(at);
        return {
          at: new Date(at).toISOString(),
          succeeded: Number(row?.succeeded ?? 0),
          failed: Number(row?.failed ?? 0),
        };
      }),
    };
  },
  refresh: poll("60s"),
});

export const homeTiles = defineResource({
  id: "home-tiles",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext) => {
    const [rows, { jobs }] = await Promise.all([
      hourly(ctx),
      ctx.client.jobs(200),
    ]);
    const live = jobs.filter((job) => job.configuration?.query).map(jobRow);
    const total = (field: string) =>
      rows.reduce((sum, row) => sum + Number(row[field] ?? 0), 0);
    const failed = total("failed");
    return [
      {
        tiles: [
          {
            label: "Running queries",
            value: live.filter((row) => row.status === "Running").length,
            detail: `${live.filter((row) => row.status === "Pending").length} pending`,
          },
          {
            label: "Failed, 24 hours",
            value: count(failed),
            detail: `of ${count(failed + total("succeeded"))} queries`,
            ...(failed ? { tone: "unavailable" } : {}),
          },
          {
            label: "Processed, 24 hours",
            value: bytes(total("processed")),
            detail: `${bytes(total("billed"))} billed`,
          },
          {
            label: "Slot time, 24 hours",
            value: millis(total("slot")),
            detail: `${count(Math.round(total("slot") / (24 * HOUR_MS)))} slots on average`,
          },
        ],
      },
    ];
  },
  refresh: poll("10s"),
});

export const homeSlowest = defineResource({
  id: "home-slowest",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<SummaryData> => {
    const since = Date.now() - 24 * HOUR_MS;
    const slowest = (await ctx.client.jobs(500)).jobs
      .filter((job) => job.configuration?.query && job.status?.state === "DONE")
      .map((job) => ({
        job,
        ms:
          Number(job.statistics?.endTime ?? 0) -
          Number(job.statistics?.startTime ?? 0),
      }))
      .filter(({ job }) => Number(job.statistics?.startTime ?? 0) > since)
      .sort((a, b) => b.ms - a.ms)
      .slice(0, 5);
    return {
      empty: "No query ran in the last 24 hours",
      items: slowest.map(({ job, ms }) => ({
        key: job.jobReference.jobId,
        title: oneLine(job.configuration?.query?.query ?? ""),
        mono: true,
        detail: insights(job)[0] ?? job.user_email,
        figure: { text: millis(ms), share: ms / (slowest[0]?.ms || 1) },
        path: `/queries/${job.jobReference.jobId}`,
      })),
    };
  },
  refresh: poll("60s"),
});

export const homeRunning = defineResource({
  id: "home-running",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext): Promise<SummaryData> => {
    const live = (await ctx.client.jobs(200)).jobs
      .filter((job) => job.configuration?.query)
      .map(jobRow)
      .filter((row) => row.canCancel);
    return {
      count: live.length,
      empty: "No query is running",
      items: live.slice(0, 5).map((row) => ({
        key: row.id,
        title: oneLine(row.sql),
        mono: true,
        detail: `${row.status} · ${row.user}`,
        since: row.startedAt ?? undefined,
        path: `/queries/${row.id}`,
      })),
    };
  },
  refresh: poll("10s"),
});
