/* What Airflow's home page shows: failures, the day's runs and what runs now. */
import {
  defineResource,
  type FailureCard,
  type FailureCardsData,
  type HeaderFact,
  type HourlyBarsData,
  poll,
  type SummaryData,
} from "@northgraindata/dsui-adapter-sdk";
import type {
  AirflowClient,
  AirflowContext,
  DagRun,
  RunPageQuery,
  TaskInstance,
} from "../context.js";
import { stateName, stateTone } from "../states.js";
import { RECENT_EVENTS } from "./activity.js";

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const since = (ms: number) => new Date(Date.now() - ms).toISOString();

const dagPath = (dagId: string) => `/dags/${encodeURIComponent(dagId)}`;

const COMPONENTS = {
  metadatabase: "Metadata database",
  scheduler: "Scheduler",
  triggerer: "Triggerer",
  "dag-processor": "DAG processor",
} as const;

export const homeHealth = defineResource({
  id: "home-health",
  query: async (_, { client }: AirflowContext) => {
    const facts: HeaderFact[] = (await client.getHealth()).map((item) => ({
      kind: "health",
      // Said in words too: a dot's color is not enough.
      label:
        item.status === "healthy"
          ? COMPONENTS[item.id]
          : `${COMPONENTS[item.id]} unhealthy`,
      tone: item.status === "healthy" ? "healthy" : "unavailable",
    }));
    return [{ facts }];
  },
  refresh: poll("30s"),
});

/** Airflow's own closing notice, which says only that something failed. */
const NOTICE =
  /task failed with exit code|marking task as|task exited with return code/i;

/**
 * The line of a task's log that most likely explains its failure: the last
 * one naming an error. It is a guess, so the whole log stays one press away.
 */
export function causeLine(lines: readonly string[]): string {
  const said = lines.filter((line) => line.trim() && !NOTICE.test(line));
  return (
    said.filter((line) => /error|exception|fail|fatal/i.test(line)).at(-1) ??
    said.at(-1) ??
    ""
  );
}

/** Failures are tall, so only a few fit before the rest of the page. */
const FAILURES_SHOWN = 3;
const HISTORY = 14;
const LOG_LINES = 200;

const took = (run: DagRun) => {
  const ms = Date.parse(run.endDate) - Date.parse(run.startDate);
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
};

const byStart = (a: TaskInstance, b: TaskInstance) =>
  a.startDate.localeCompare(b.startDate);

async function failureOf(
  client: AirflowClient,
  dagId: string,
): Promise<FailureCard | undefined> {
  const { items: newestFirst } = await client.listRunsOfDags([dagId], {
    limit: HISTORY,
    offset: 0,
    since: since(90 * DAY_MS),
  });
  const failed = newestFirst.find((run) => run.state === "failed");
  if (!failed) return undefined;
  const finished = newestFirst.filter(
    (run) => run.state === "failed" || run.state === "success",
  );
  const after = finished.findIndex((run) => run.state !== "failed");
  const streak = after === -1 ? finished.length : after;
  const task = (await client.listTaskInstances(dagId, failed.dagRunId))
    .filter((item) => item.state === "failed")
    .sort(byStart)[0];
  let log: string[] = [];
  let cause = "No task of this run is marked failed.";
  if (task)
    try {
      log = (
        await client.getTaskLog({
          dagId,
          dagRunId: failed.dagRunId,
          taskId: task.taskId,
          mapIndex: task.mapIndex,
          tryNumber: task.tryNumber,
        })
      )
        .flatMap((entry) => entry.event.split("\n"))
        .slice(-LOG_LINES);
      cause = causeLine(log) || "The log is empty.";
    } catch {
      // One missing log must not hide the failure itself.
      cause = "The log could not be read.";
    }
  return {
    id: dagId,
    title: dagId,
    streak,
    cause,
    detail: task
      ? `task ${task.taskId} · ${task.operator} · try ${task.tryNumber} of ${Math.max(task.tryNumber, task.maxTries + 1)}`
      : "",
    at: failed.startDate || failed.runAfter,
    path: dagPath(dagId),
    log,
    history: [...newestFirst].reverse().map((run) => ({
      label: stateName(run.state),
      tone: stateTone(run.state),
      startedAt: run.startDate,
      durationMs: took(run),
    })),
    record: { dagId, dagRunId: failed.dagRunId },
  };
}

const dayRuns = (state: string, limit: number, offset = 0): RunPageQuery => ({
  limit,
  offset,
  state,
  since: since(DAY_MS),
});

async function failingDagIds(client: AirflowClient) {
  if (client.dagFilters.includes("latest")) {
    const page = await client.listDagPage({
      limit: FAILURES_SHOWN,
      offset: 0,
      search: "",
      paused: false,
      latest: "failed",
      order: "-last_run_start_date",
    });
    return {
      ongoing: true,
      total: page.total,
      ids: page.items.map((dag) => dag.dagId),
    };
  }
  // Airflow 2 cannot filter DAGs by their latest run, so these are the day's.
  const page = await client.listRunPage(dayRuns("failed", 100));
  const ids = [...new Set(page.items.map((run) => run.dagId))];
  return { ongoing: false, total: ids.length, ids };
}

export const homeFailures = defineResource({
  id: "home-failures",
  query: async (_, { client }: AirflowContext): Promise<FailureCardsData> => {
    const failing = await failingDagIds(client);
    const items = (
      await Promise.all(
        failing.ids
          .slice(0, FAILURES_SHOWN)
          .map((dagId) => failureOf(client, dagId)),
      )
    ).filter((item) => item !== undefined);
    return {
      title: failing.ongoing ? "Failing now" : "Failed in the last 24 hours",
      total: failing.total,
      items,
      all: failing.ongoing
        ? {
            label: `Show all ${failing.total} failing DAGs`,
            path: "/dags?latest=failed",
          }
        : { label: "Show all failed runs", path: "/runs?state=failed" },
      calm: {
        title: failing.ongoing
          ? "No DAG is failing"
          : "No run failed in the last 24 hours",
        text: failing.ongoing
          ? "No active DAG's latest run failed."
          : "Every run that finished in that time succeeded.",
        action: { label: "See past runs", path: "/runs" },
      },
    };
  },
  refresh: poll("30s"),
});

/** The most runs of one state counted for the chart. */
const COUNTED = 1000;

async function runsOfDay(client: AirflowClient, state: string) {
  const items: DagRun[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (items.length < Math.min(total, COUNTED)) {
    const page = await client.listRunPage(dayRuns(state, 100, items.length));
    total = page.total;
    if (!page.items.length) break;
    items.push(...page.items);
  }
  return { items, cut: total > items.length };
}

export const homeHours = defineResource({
  id: "home-hours",
  query: async (_, { client }: AirflowContext): Promise<HourlyBarsData> => {
    const [succeeded, failed] = await Promise.all([
      runsOfDay(client, "success"),
      runsOfDay(client, "failed"),
    ]);
    const first = Math.floor(Date.now() / HOUR_MS) * HOUR_MS - 23 * HOUR_MS;
    const hours = Array.from({ length: 24 }, (_, index) => ({
      at: new Date(first + index * HOUR_MS).toISOString(),
      succeeded: 0,
      failed: 0,
    }));
    const count = (runs: DagRun[], key: "succeeded" | "failed") => {
      for (const run of runs) {
        const at = Date.parse(run.startDate || run.runAfter);
        const hour = hours[Math.floor((at - first) / HOUR_MS)];
        if (hour) hour[key] += 1;
      }
    };
    count(succeeded.items, "succeeded");
    count(failed.items, "failed");
    return {
      hours,
      ...(succeeded.cut || failed.cut
        ? {
            note: `Counts the newest ${COUNTED.toLocaleString("en-US")} runs of each state.`,
          }
        : {}),
    };
  },
  refresh: poll("60s"),
});

const ROWS = 5;
const POOLS_SHOWN = 6;

export const homePools = defineResource({
  id: "home-pools",
  query: async (_, { client }: AirflowContext): Promise<SummaryData> => {
    const page = await client.listPoolPage({
      limit: 100,
      offset: 0,
      search: "",
    });
    return {
      empty: "No pools.",
      // The busiest first, so a full pool is never cut off.
      items: [...page.items]
        .sort(
          (a, b) =>
            b.queuedSlots - a.queuedSlots ||
            b.occupiedSlots / (b.slots || 1) - a.occupiedSlots / (a.slots || 1),
        )
        .slice(0, POOLS_SHOWN)
        .map((pool) => ({
          key: pool.name,
          title: pool.name,
          detail: `${pool.runningSlots} of ${pool.slots}${pool.queuedSlots ? ` · ${pool.queuedSlots} waiting` : ""}`,
          meter: { value: pool.runningSlots, max: pool.slots },
        })),
    };
  },
  refresh: poll("15s"),
});

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)];

const minutes = (ms: number) => {
  const total = Math.max(1, Math.round(ms / 60_000));
  return total < 60
    ? `${total} min`
    : `${Math.floor(total / 60)} h ${total % 60} min`;
};

export const homeRunning = defineResource({
  id: "home-running",
  query: async (_, { client }: AirflowContext): Promise<SummaryData> => {
    const running = await client.listRunPage({
      limit: ROWS,
      offset: 0,
      state: "running",
      since: since(30 * DAY_MS),
    });
    const ids = [...new Set(running.items.map((run) => run.dagId))];
    const past = ids.length
      ? await client.listRunsOfDags(ids, {
          limit: 100,
          offset: 0,
          state: "success",
          since: since(30 * DAY_MS),
        })
      : { items: [] };
    return {
      count: running.total,
      empty: "Nothing is running.",
      items: running.items.map((run) => {
        const usual = median(
          past.items
            .filter((item) => item.dagId === run.dagId)
            .flatMap((item) => took(item) ?? []),
        );
        return {
          key: run.dagRunId,
          title: run.dagId,
          pill: { label: "Running", tone: "info" },
          atLabel: "since",
          at: run.startDate,
          detail: usual === undefined ? "" : `usually ${minutes(usual)}`,
          path: dagPath(run.dagId),
        };
      }),
    };
  },
  refresh: poll("10s"),
});

export const homeChanges = defineResource({
  id: "home-changes",
  query: async (_, { client }: AirflowContext): Promise<SummaryData> => {
    // Airflow cannot ask for "not airflow", so the latest events are read.
    const { items } = await client.listEventLogPage({
      limit: 100,
      offset: 0,
      search: "",
    });
    return {
      empty: `No person's change among the latest ${Math.min(100, RECENT_EVENTS)} events.`,
      items: items
        .filter((item) => item.owner && item.owner !== "airflow")
        .slice(0, ROWS)
        .map((item) => ({
          key: item.eventLogId,
          title: item.event,
          mono: true,
          initials: item.owner,
          detail: item.dagId,
          endAt: item.timestamp,
          path: item.dagId ? dagPath(item.dagId) : "/event-logs",
        })),
    };
  },
  refresh: poll("30s"),
});
