/* Runs of every DAG, newest first, with a count for each state. */
import {
  defineResource,
  type Page,
  pageInput,
  poll,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { AirflowContext, DagRun, RunPageQuery } from "../context.js";
import { DAG_RUN_STATES, stateName, stateTone } from "../states.js";

const DAY_MS = 86_400_000;
/** The most DAGs a search may match; their IDs travel in one request. */
const SEARCHED_DAGS = 100;
const RANGES = { "": 1, "7d": 7, "30d": 30 } as const;

/** Airflow's `run_type` values, as its API specification lists them. */
export const RUN_TYPES: Record<string, string> = {
  scheduled: "Scheduled",
  manual: "Manual",
  backfill: "Backfill",
  asset_triggered: "Asset triggered",
  dataset_triggered: "Dataset triggered",
};

/** How long a run took, or what stands in for a time it does not have yet. */
export interface RunDuration {
  ms: number | null;
  /** The start of a run still going, so its time can be counted. */
  since?: string;
  note?: "waiting";
}

function durationOf(run: DagRun): RunDuration {
  if (run.state === "queued") return { ms: null, note: "waiting" };
  if (run.state === "running" && run.startDate)
    return { ms: null, since: run.startDate };
  const took = Date.parse(run.endDate) - Date.parse(run.startDate);
  return { ms: Number.isFinite(took) && took >= 0 ? took : null };
}

function row(run: DagRun) {
  return {
    dagId: run.dagId,
    dagRunId: run.dagRunId,
    state: run.state,
    stateLabel: stateName(run.state),
    // Waiting reads as grey, apart from what is running.
    stateTone: run.state === "queued" ? "queued" : stateTone(run.state),
    // A type this list does not know keeps its own name.
    typeLabel: RUN_TYPES[run.runType] ?? run.runType,
    startedAt: run.startDate,
    duration: durationOf(run),
  };
}

export type RunRow = ReturnType<typeof row>;
export type RunList = Page<RunRow>;

export const runs = defineResource({
  id: "runs",
  input: pageInput.extend({
    state: z.enum(["", ...DAG_RUN_STATES]).default(""),
    type: z.string().max(40).default(""),
    range: z.enum(["", "7d", "30d"]).default(""),
  }),
  query: async (input, ctx: AirflowContext): Promise<RunList> => {
    const { client } = ctx;
    let found: string[] | undefined;
    if (input.search) {
      const matches = await client.listDagPage({
        limit: SEARCHED_DAGS,
        offset: 0,
        search: input.search,
      });
      // Showing the runs of only some matches would look like all of them.
      const crowded = matches.total > SEARCHED_DAGS;
      if (crowded || !matches.items.length)
        return {
          total: 0,
          items: [],
          supports: client.runFilters.filter((name) => name !== "type"),
          ...(crowded
            ? {
                notice: `${matches.total.toLocaleString("en-US")} DAGs match. Type more of the name to see their runs.`,
              }
            : {}),
        };
      found = matches.items.map((dag) => dag.dagId);
    }
    const list = (query: RunPageQuery) =>
      found ? client.listRunsOfDags(found, query) : client.listRunPage(query);
    const base: RunPageQuery = {
      limit: input.limit,
      offset: input.offset,
      runType:
        !found && client.runFilters.includes("type")
          ? input.type || undefined
          : undefined,
      since: new Date(Date.now() - RANGES[input.range] * DAY_MS).toISOString(),
    };
    const count = async (state?: string) =>
      (await list({ ...base, state, limit: 1, offset: 0 })).total;
    const [page, all, ...states] = await Promise.all([
      list({ ...base, state: input.state || undefined }),
      count(),
      ...DAG_RUN_STATES.map(count),
    ]);
    return {
      total: page.total,
      items: page.items.map(row),
      counts: {
        state: Object.fromEntries([
          ["", all],
          ...DAG_RUN_STATES.map((state, at) => [state, states[at] ?? 0]),
        ]),
      },
      supports: found
        ? client.runFilters.filter((name) => name !== "type")
        : client.runFilters,
    };
  },
  refresh: poll("10s"),
});
