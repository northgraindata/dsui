/*
 * The DAG list: one page from Airflow with each DAG's recent runs, the counts
 * its segments show and the values its filters offer.
 */
import type { Page, PageQuery } from "@northgraindata/dsui-adapter-sdk";
import type {
  AirflowClient,
  DagOrder,
  DagPageQuery,
  DagRun,
  DagSummary,
} from "../context.js";
import { stateName, stateTone } from "../states.js";

/** Runs in each row's history. */
export const HISTORY = 14;
/** Each DAG's history is its own request, so only a few run at once. */
const PARALLEL = 6;
const CHOICES_TTL_MS = 5 * 60_000;

export interface DagListInput extends PageQuery {
  status: "" | "active" | "paused";
  latest: "" | "failed" | "running";
  tag: string;
  owner: string;
  sort: "" | "name" | "recent" | "next";
}

const orders: Record<DagListInput["sort"], DagOrder> = {
  "": "dag_id",
  name: "dag_id",
  recent: "-last_run_start_date",
  next: "next_dagrun",
};

export interface HistoryRun {
  state: string;
  label: string;
  tone: string;
  startedAt: string;
  /** Unknown until the run has both started and ended. */
  durationMs: number | null;
}

const historyRun = (run: DagRun): HistoryRun => {
  const took = Date.parse(run.endDate) - Date.parse(run.startDate);
  return {
    state: run.state,
    label: stateName(run.state),
    tone: stateTone(run.state),
    startedAt: run.startDate || run.logicalDate,
    durationMs: Number.isFinite(took) && took >= 0 ? took : null,
  };
};

async function inBatches<TItem, TResult>(
  items: readonly TItem[],
  size: number,
  work: (item: TItem) => Promise<TResult>,
): Promise<TResult[]> {
  const results: TResult[] = [];
  for (let start = 0; start < items.length; start += size)
    results.push(
      ...(await Promise.all(items.slice(start, start + size).map(work))),
    );
  return results;
}

async function row(client: AirflowClient, dag: DagSummary) {
  const { items } = await client.listDagRunPage(dag.dagId, {
    limit: HISTORY,
    offset: 0,
    search: "",
  });
  const [latest] = items;
  const history = items.map(historyRun).reverse();
  const last = history.at(-1);
  return {
    dagId: dag.dagId,
    name: dag.name,
    isPaused: dag.isPaused,
    tags: dag.tagList,
    owners: dag.owners,
    schedule: dag.schedule,
    // A paused DAG is not about to run, whatever date Airflow still holds.
    nextRunAt: dag.isPaused ? "" : dag.nextRun,
    lastRunAt: latest ? latest.startDate || latest.logicalDate : "",
    lastRunDurationMs: last?.durationMs ?? null,
    statusLabel: dag.isPaused ? "Paused" : (last?.label ?? "Never run"),
    statusTone: dag.isPaused ? "muted" : (last?.tone ?? "muted"),
    history,
  };
}

export type DagRow = Awaited<ReturnType<typeof row>>;
export type DagList = Page<DagRow>;

type Choices = { tag: string[]; owner: string[] };

/** Choices change rarely and reading them can take many requests. */
const cache = new WeakMap<
  AirflowClient,
  { until: number; value: Promise<Choices> }
>();

const sorted = (values: Iterable<string>) =>
  [...new Set(values)].sort((a, b) => a.localeCompare(b));

async function readChoices(client: AirflowClient): Promise<Choices> {
  const withOwners = client.dagFilters.includes("owner");
  // Airflow 3 lists its tags. Owners, and Airflow 2's tags, are only on DAGs.
  if (withOwners) {
    const [tag, dags] = await Promise.all([
      client.listDagTags(),
      client.listDags(),
    ]);
    return { tag, owner: sorted(dags.flatMap((dag) => dag.ownerList)) };
  }
  const dags = await client.listDags();
  return { tag: sorted(dags.flatMap((dag) => dag.tagList)), owner: [] };
}

function choicesOf(client: AirflowClient) {
  const found = cache.get(client);
  if (found && found.until > Date.now()) return found.value;
  const value = readChoices(client);
  cache.set(client, { until: Date.now() + CHOICES_TTL_MS, value });
  // A failed read must not be remembered.
  value.catch(() => cache.delete(client));
  return value;
}

export async function dagList(
  input: DagListInput,
  client: AirflowClient,
): Promise<DagList> {
  const can = (param: string) => client.dagFilters.includes(param);
  /** What every segment keeps: the search, the tag and the owner. */
  const base: DagPageQuery = {
    limit: input.limit,
    offset: input.offset,
    search: input.search,
    tag: input.tag || undefined,
    owner: can("owner") ? input.owner || undefined : undefined,
  };
  const count = async (query: Partial<DagPageQuery>) =>
    (await client.listDagPage({ ...base, ...query, limit: 1, offset: 0 }))
      .total;
  const [page, all, active, paused, latest, choices] = await Promise.all([
    client.listDagPage({
      ...base,
      paused: input.status ? input.status === "paused" : undefined,
      latest: (can("latest") && input.latest) || undefined,
      order: can("sort") ? orders[input.sort] : "dag_id",
    }),
    count({}),
    count({ paused: false }),
    count({ paused: true }),
    can("latest")
      ? Promise.all([count({ latest: "failed" }), count({ latest: "running" })])
      : undefined,
    choicesOf(client),
  ]);
  return {
    total: page.total,
    items: await inBatches(page.items, PARALLEL, (dag) => row(client, dag)),
    counts: {
      status: { "": all, active, paused },
      ...(latest ? { latest: { failed: latest[0], running: latest[1] } } : {}),
    },
    choices: {
      tag: choices.tag,
      ...(can("owner") ? { owner: choices.owner } : {}),
    },
    supports: client.dagFilters,
  };
}
