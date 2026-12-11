/* Scheduled queries and transfers, and load jobs. */
import { defineResource, poll, z } from "@northgraindata/dsui-adapter-sdk";
import type { Transfer, TransferRun } from "../client.js";
import type { BigQueryContext } from "../context.js";
import { bytes, isoTime, millis } from "../values.js";

const TONES: Record<string, string> = {
  SUCCEEDED: "healthy",
  FAILED: "unavailable",
  RUNNING: "info",
  PENDING: "degraded",
};

export const stateLabel = (state: string) =>
  state.charAt(0) + state.slice(1).toLowerCase();

export const transferId = (transfer: Transfer) =>
  transfer.name.split("/").at(-1) ?? "";

export const duration = (run: TransferRun) =>
  run.startTime && run.endTime
    ? Date.parse(run.endTime) - Date.parse(run.startTime)
    : null;

export const history = (runs: readonly TransferRun[]) =>
  [...runs].reverse().map((run) => ({
    label: stateLabel(run.state),
    tone: TONES[run.state] ?? "muted",
    startedAt: run.startTime ?? run.runTime ?? "",
    durationMs: duration(run),
  }));

export async function schedules(ctx: BigQueryContext) {
  const transfers = await ctx.client.transfers();
  return Promise.all(
    transfers.map(async (transfer) => ({
      transfer,
      runs: await ctx.client.transferRuns(transfer.name),
    })),
  );
}

function scheduleRow({
  transfer,
  runs,
}: {
  transfer: Transfer;
  runs: TransferRun[];
}) {
  const last = runs[0];
  const status = transfer.disabled
    ? "Paused"
    : last
      ? stateLabel(last.state)
      : "No runs";
  return {
    id: transferId(transfer),
    name: transfer.displayName,
    kind:
      transfer.dataSourceId === "scheduled_query"
        ? "Scheduled query"
        : transfer.dataSourceId.replaceAll("_", " "),
    into: transfer.destinationDatasetId ?? "-",
    schedule: transfer.schedule ?? "On demand",
    status,
    tone: transfer.disabled ? "muted" : (TONES[last?.state ?? ""] ?? "muted"),
    detail:
      !transfer.disabled && last?.state === "FAILED"
        ? (last.errorStatus?.message ?? "")
        : "",
    history: history(runs),
    next: transfer.disabled ? null : (transfer.nextRunTime ?? null),
    paused: Boolean(transfer.disabled),
  };
}

export const scheduleList = defineResource({
  id: "schedules",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext) =>
    (await schedules(ctx)).map(scheduleRow),
  refresh: poll("30s"),
});

const idInput = z.object({ id: z.string().min(1) });

export async function findTransfer(ctx: BigQueryContext, id: string) {
  const found = (await ctx.client.transfers()).find(
    (transfer) => transferId(transfer) === id,
  );
  if (!found) throw new Error("This schedule no longer exists.");
  return found;
}

export const scheduleDetail = defineResource({
  id: "schedule",
  input: idInput,
  query: async ({ id }, ctx: BigQueryContext) => {
    const transfer = await findTransfer(ctx, id);
    const runs = await ctx.client.transferRuns(transfer.name);
    const row = scheduleRow({ transfer, runs });
    return [
      {
        ...row,
        query: String(transfer.params?.query ?? ""),
        facts: [
          { kind: "state", label: row.status, tone: row.tone },
          { kind: "text", label: row.schedule },
          { kind: "text", label: row.kind },
        ],
      },
    ];
  },
});

export const scheduleRuns = defineResource({
  id: "schedule-runs",
  input: idInput,
  query: async ({ id }, ctx: BigQueryContext) => {
    const transfer = await findTransfer(ctx, id);
    return (await ctx.client.transferRuns(transfer.name)).map((run) => {
      const ms = duration(run);
      return {
        status: stateLabel(run.state),
        tone: TONES[run.state] ?? "muted",
        at: run.runTime ?? run.startTime ?? null,
        duration: ms === null ? "-" : millis(ms),
        error: run.errorStatus?.message ?? "",
      };
    });
  },
});

export const loadJobs = defineResource({
  id: "load-jobs",
  input: z.object({}),
  query: async (_, ctx: BigQueryContext) =>
    (await ctx.client.jobs(500)).jobs
      .filter((job) => job.configuration?.load)
      .map((job) => {
        const load = job.configuration?.load;
        const target = load?.destinationTable;
        const error = job.status?.errorResult?.message ?? "";
        const state = job.status?.state ?? job.state ?? "";
        return {
          at: isoTime(job.statistics?.creationTime),
          source: load?.sourceUris?.join(", ") ?? "Uploaded file",
          into: target ? `${target.datasetId}.${target.tableId}` : "-",
          read: bytes(Number(job.statistics?.totalBytesProcessed ?? 0)),
          status: error
            ? "Failed"
            : state === "DONE"
              ? "Succeeded"
              : stateLabel(state),
          tone: error ? "unavailable" : state === "DONE" ? "healthy" : "info",
          detail: error,
        };
      }),
  refresh: poll("30s"),
});
