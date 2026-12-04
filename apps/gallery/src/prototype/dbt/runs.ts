/*
 * What ran: invocations and their results, as run_results.json and
 * sources.json report them. Threads are assigned the way dbt would: a node
 * starts when its parents are done and a thread is free.
 */
import { everythingHealthy, hash } from "../dagster/scenario";
import { ago, NOW } from "../shared/time";
import { mode } from "./mode";
import {
  type DataTest,
  named,
  type Resource,
  resourceByKey,
  resources,
  select,
  testByKey,
  tests,
} from "./project";
import type { FreshnessStatus, ResultStatus, RunStatus } from "./states";

export type Command = "build" | "run" | "test" | "source freshness" | "compile";

export interface Result {
  /** A resource's or a test's unique id. */
  node: string;
  status: ResultStatus;
  thread: number;
  /** Seconds after the run started, and how long it took. */
  from: number;
  seconds: number;
  message: string;
  failures?: number;
  rows?: number;
}

export interface Invocation {
  id: string;
  command: Command;
  select?: string;
  target: string;
  threads: number;
  status: RunStatus;
  started: Date;
  seconds: number;
  /** Who or what started it. */
  cause: string;
  job?: string;
  branch?: string;
  sha?: string;
  fullRefresh: boolean;
}

export interface Job {
  id: string;
  name: string;
  command: Command;
  select?: string;
  cron?: string;
  cronText: string;
  environment: string;
}

export const jobs: Job[] = [
  {
    id: "70401",
    name: "Hourly finance build",
    command: "build",
    select: "+tag:finance",
    cron: "0 * * * *",
    cronText: "Every hour",
    environment: "Production",
  },
  {
    id: "70388",
    name: "Daily full build",
    command: "build",
    cron: "0 5 * * *",
    cronText: "Daily at 05:00",
    environment: "Production",
  },
  {
    id: "70412",
    name: "Source freshness",
    command: "source freshness",
    cron: "30 */2 * * *",
    cronText: "Every 2 hours at :30",
    environment: "Production",
  },
  {
    id: "70455",
    name: "Pull request check",
    command: "build",
    select: "state:modified+",
    cronText: "On pull requests",
    environment: "CI",
  },
];

const dbtError =
  "Database Error in model fct_invoices (models/marts/finance/fct_invoices.sql)\n  000904 (42000): SQL compilation error: error line 14 at position 4\n  invalid identifier 'COUPON_PERCENT_OFF'\n  compiled code at target/run/acme/models/marts/finance/fct_invoices.sql";

/** Tests that return rows, how many, and what that makes of them. */
const returning: Record<string, [status: "fail" | "warn", rows: number]> =
  everythingHealthy
    ? {}
    : {
        "test.acme.assert_mrr_is_never_negative": ["fail", 3],
        "test.acme.unique_rpt_retention_weekly_retention_weekly_id": [
          "fail",
          14,
        ],
        "test.acme.unique_dim_customers_email": ["warn", 37],
        "test.acme.relationships_fct_charges_account_id": ["warn", 12],
        "test.acme.relationships_int_marketing_touches_account_id": [
          "warn",
          208,
        ],
      };

const baseSeconds = (resource: Resource) =>
  resource.materialized === "view"
    ? 1 + (hash(resource.name) % 30) / 10
    : resource.materialized === "incremental"
      ? 14 + (hash(resource.name) % 60)
      : resource.type === "seed"
        ? 2 + (hash(resource.name) % 4)
        : 6 + (hash(resource.name) % 45);

const runnable = resources.filter(
  (item) =>
    ["model", "seed", "snapshot"].includes(item.type) &&
    item.materialized !== "ephemeral",
);

/** The nodes a command with a selection runs. */
export function plan(command: Command, selection?: string) {
  const picked =
    selection && selection !== "state:modified+"
      ? (select(selection) ?? new Set<string>())
      : selection
        ? (select("fct_invoices+") ?? new Set<string>())
        : undefined;
  const models =
    command === "test" || command === "source freshness"
      ? []
      : runnable.filter((item) => !picked || picked.has(item.key));
  const checked =
    command === "build" || command === "test"
      ? tests.filter((item) => !picked || picked.has(item.resource))
      : [];
  return { models, tests: checked, picked };
}

const built = new Map<string, Result[]>();

/** One run's results, scheduled onto its threads. */
export function resultsOf(run: Invocation): Result[] {
  const found = built.get(run.id);
  if (found) return found;
  const { models, tests: checked } = plan(run.command, run.select);
  const broken =
    !everythingHealthy &&
    run.status === "error" &&
    run.command !== "source freshness"
      ? named("fct_invoices").key
      : undefined;
  const failed = new Set<string>();
  const free = Array.from({ length: run.threads }, () => 0);
  const done = new Map<string, number>();
  const results: Result[] = [];
  const schedule = (
    node: string,
    waitsFor: readonly string[],
    seconds: number,
  ) => {
    const ready = Math.max(0, ...waitsFor.map((key) => done.get(key) ?? 0));
    let thread = 0;
    free.forEach((at, index) => {
      if (at < (free[thread] as number)) thread = index;
    });
    const from = Math.max(ready, free[thread] as number);
    free[thread] = from + seconds;
    done.set(node, from + seconds);
    return { thread, from, seconds };
  };
  // A parent that is ephemeral or not selected passes the wait on to its own.
  const waits = (item: Resource): string[] =>
    item.deps.flatMap((key) =>
      done.has(key) ? [key] : waits(resourceByKey.get(key) as Resource),
    );
  const upstreamFailed = (item: Resource): boolean =>
    item.deps.some(
      (key) =>
        failed.has(key) || upstreamFailed(resourceByKey.get(key) as Resource),
    );
  const testsFor = (key: string) =>
    checked.filter((item) => item.resource === key);
  const runTest = (test: DataTest, skipped: boolean) => {
    const found = skipped ? undefined : returning[test.key];
    // A failure belongs to the runs that failed; warnings are in every run.
    const planned =
      found?.[0] === "fail" && run.status !== "error" ? undefined : found;
    const status: ResultStatus = skipped ? "skipped" : (planned?.[0] ?? "pass");
    const timing = schedule(
      test.key,
      [test.resource],
      skipped ? 0 : 0.4 + (hash(test.name + run.id) % 25) / 10,
    );
    results.push({
      node: test.key,
      status,
      ...timing,
      failures: planned?.[1] ?? 0,
      message: skipped
        ? "Skipped because its model did not build."
        : planned
          ? `Got ${planned[1]} result${planned[1] === 1 ? "" : "s"}, configured to ${status === "fail" ? "fail" : "warn"} if != 0`
          : "",
    });
    if (status === "fail") failed.add(test.resource);
  };
  const order: Resource[] = [];
  const seen = new Set<string>();
  const visit = (item: Resource) => {
    if (seen.has(item.key)) return;
    seen.add(item.key);
    for (const key of item.deps) visit(resourceByKey.get(key) as Resource);
    if (models.includes(item)) order.push(item);
  };
  for (const item of models) visit(item);
  for (const item of order) {
    const skipped = upstreamFailed(item);
    const status: ResultStatus = skipped
      ? "skipped"
      : item.key === broken
        ? "error"
        : "success";
    const jitter = 0.8 + (hash(run.id + item.name) % 45) / 100;
    const timing = schedule(
      item.key,
      waits(item),
      skipped
        ? 0
        : Math.round(
            baseSeconds(item) * jitter * (run.fullRefresh ? 2.4 : 1) * 10,
          ) / 10,
    );
    const rows =
      200 + (hash(item.name) % 900_000) + (hash(run.id + item.name) % 500);
    results.push({
      node: item.key,
      status,
      ...timing,
      rows:
        status === "success" && item.materialized !== "view" ? rows : undefined,
      message: skipped
        ? "Skipped because a parent did not succeed."
        : status === "error"
          ? dbtError
          : item.materialized === "view"
            ? "SUCCESS 1"
            : `SUCCESS ${rows.toLocaleString("en")} rows`,
    });
    if (status === "error") failed.add(item.key);
    for (const test of testsFor(item.key)) runTest(test, status !== "success");
  }
  if (run.command === "test") for (const test of checked) runTest(test, false);
  // A run in progress has only the results it has got to.
  const elapsed = (NOW.getTime() - run.started.getTime()) / 1000;
  const reached =
    run.status === "running"
      ? results.filter((item) => item.from + item.seconds <= elapsed)
      : results;
  built.set(run.id, reached);
  return reached;
}

const id = (seed: string) =>
  mode === "cloud"
    ? String(441_000_000 + (hash(seed) % 999_999))
    : `${hash(seed).toString(16).padStart(8, "0")}-${hash(`${seed}b`).toString(16).slice(0, 4).padStart(4, "0")}`;

function invocation(
  job: Job,
  minutes: number,
  extra: Partial<Invocation> = {},
): Invocation {
  const started = ago(minutes);
  const run: Invocation = {
    id: id(`${job.id}:${minutes}`),
    command: job.command,
    select: job.select,
    target: job.environment === "CI" ? "ci" : "prod",
    threads: mode === "local" ? 4 : 8,
    status: "success",
    started,
    seconds: 0,
    cause:
      mode === "cloud"
        ? job.cron
          ? "Triggered by schedule"
          : "Pull request #1284"
        : mode === "push"
          ? "Pushed from CI"
          : "Run on this host",
    job: mode === "cloud" ? job.id : undefined,
    branch:
      mode === "cloud"
        ? job.environment === "CI"
          ? "fix/coupon-columns"
          : "main"
        : undefined,
    sha:
      mode === "cloud"
        ? hash(`${job.id}${minutes}`).toString(16).slice(0, 7)
        : undefined,
    fullRefresh: false,
    ...extra,
  };
  if (run.command === "source freshness")
    run.seconds = 22 + (hash(run.id) % 20);
  else if (run.status === "queued" || run.status === "starting")
    run.seconds = 0;
  else if (run.status === "running")
    run.seconds = Math.round((NOW.getTime() - started.getTime()) / 1000);
  else
    run.seconds = Math.round(
      Math.max(3, ...resultsOf(run).map((item) => item.from + item.seconds)) +
        4,
    );
  return run;
}

const byId = new Map(jobs.map((job) => [job.id, job]));
const job = (key: string) => byId.get(key) as Job;

function history(): Invocation[] {
  const made: Invocation[] = [];
  const broken = (index: number) => !everythingHealthy && index < 3;
  for (let index = 0; index < 120; index += 1)
    made.push(
      invocation(job("70401"), 55 + index * 60, {
        status: broken(index) ? "error" : "success",
      }),
    );
  for (let index = 0; index < 14; index += 1)
    made.push(
      invocation(job("70388"), 540 + index * 1440, {
        status: broken(index * 3) ? "error" : "success",
      }),
    );
  for (let index = 0; index < 60; index += 1)
    made.push(
      invocation(job("70412"), 90 + index * 120, {
        status: !everythingHealthy && index < 4 ? "error" : "success",
      }),
    );
  for (let index = 0; index < 9; index += 1)
    made.push(
      invocation(job("70455"), 140 + index * 590, { status: "success" }),
    );
  if (mode === "cloud") {
    made.push(invocation(job("70455"), 3, { status: "running" }));
    made.push(
      invocation(job("70388"), 1, {
        status: "queued",
        cause: "Triggered from DSUI",
      }),
    );
    made.push(invocation(job("70455"), 700, { status: "cancelled" }));
  }
  return made.sort((a, b) => b.started.getTime() - a.started.getTime());
}

const all = history();
/** Local mode keeps what DSUI ran; push keeps 14 days of what CI sent. */
export const runs: Invocation[] =
  mode === "local"
    ? all.filter((run) => run.target === "prod").slice(0, 18)
    : mode === "push"
      ? all.filter(
          (run) => NOW.getTime() - run.started.getTime() < 14 * 86_400_000,
        )
      : all;

export const runById = new Map(runs.map((run) => [run.id, run]));
export const isActive = (run: Invocation) =>
  ["queued", "starting", "running"].includes(run.status);

/**
 * Whether a run says something about the project's state. A pull request's run
 * builds another branch, so it must not make production look fixed or broken.
 */
const counts = (run: Invocation) =>
  !isActive(run) &&
  run.status !== "cancelled" &&
  run.command !== "source freshness" &&
  run.target !== "ci";

/** The newest such run that has a result for a node. */
export interface Latest {
  run: Invocation;
  result: Result;
}

export const latest = new Map<string, Latest>();
for (const run of runs) {
  if (!counts(run)) continue;
  for (const result of resultsOf(run))
    if (!latest.has(result.node)) latest.set(result.node, { run, result });
}

/** A node's results over the newest runs that had it, newest first. */
export function historyOf(node: string, most = 20): Latest[] {
  const found: Latest[] = [];
  for (const run of runs) {
    if (found.length >= most) break;
    if (!counts(run)) continue;
    const result = resultsOf(run).find((item) => item.node === node);
    if (result) found.push({ run, result });
  }
  return found;
}

export interface Freshness {
  source: string;
  status: FreshnessStatus;
  loadedAt?: Date;
  checkedAt: Date;
  warnHours: number;
  errorHours: number;
  error?: string;
}

const freshnessRun = runs.find((run) => run.command === "source freshness");

export const freshness: Freshness[] = !freshnessRun
  ? []
  : resources
      .filter(
        (item) =>
          item.type === "source" && !item.name.startsWith("segment.identifies"),
      )
      .map((item) => {
        const late: Record<string, number> = everythingHealthy
          ? {}
          : { "hubspot.ad_spend": 31 * 60, "segment.page_views": 9 * 60 };
        const minutes = late[item.name] ?? 8 + (hash(item.name) % 90);
        const hours = minutes / 60;
        const warnHours = item.name.startsWith("hubspot") ? 12 : 6;
        const errorHours = warnHours * 2;
        return {
          source: item.key,
          status:
            hours > errorHours ? "error" : hours > warnHours ? "warn" : "pass",
          loadedAt: new Date(freshnessRun.started.getTime() - minutes * 60_000),
          checkedAt: freshnessRun.started,
          warnHours,
          errorHours,
        };
      });

export const freshnessByKey = new Map(
  freshness.map((item) => [item.source, item]),
);

export const nodeName = (key: string) =>
  resourceByKey.get(key)?.name ?? testByKey.get(key)?.name ?? key;

/** The line of a message that says what is wrong, not the heading above it. */
export function causeOf(message: string): string {
  const lines = message.split("\n").map((line) => line.trim());
  return (
    lines.find((line) =>
      /invalid|denied|exceeded|does not exist/i.test(line),
    ) ??
    lines[1] ??
    lines[0] ??
    ""
  );
}

/** The command as one would type it. */
export const commandLine = (run: {
  command: Command;
  select?: string;
  target?: string;
  fullRefresh?: boolean;
}) =>
  [
    "dbt",
    run.command,
    run.select ? `--select ${run.select}` : "",
    run.target ? `--target ${run.target}` : "",
    run.fullRefresh ? "--full-refresh" : "",
  ]
    .filter(Boolean)
    .join(" ");

/** The log dbt prints, built from the run's results. */
export function logOf(run: Invocation): string[] {
  const results = [...resultsOf(run)].sort(
    (a, b) => a.from + a.seconds - (b.from + b.seconds),
  );
  const clockAt = (seconds: number) =>
    new Date(run.started.getTime() + seconds * 1000).toTimeString().slice(0, 8);
  const lines = [
    `${clockAt(0)}  Running with dbt=1.9.1`,
    `${clockAt(1)}  Concurrency: ${run.threads} threads (target='${run.target}')`,
  ];
  results.forEach((item, index) => {
    const word =
      item.status === "success"
        ? "OK"
        : item.status === "pass"
          ? "PASS"
          : item.status.toUpperCase();
    lines.push(
      `${clockAt(item.from + item.seconds)}  ${index + 1} of ${results.length} ${word} ${nodeName(item.node)} [${item.seconds.toFixed(2)}s]`,
    );
  });
  for (const item of results.filter(
    (entry) => entry.status === "error" || entry.status === "fail",
  ))
    lines.push(
      `${clockAt(run.seconds - 2)}  ${item.status === "fail" ? `Failure in test ${nodeName(item.node)}` : ""}${item.status === "error" ? item.message : `\n  ${item.message}`}`,
    );
  const count = (status: string) =>
    results.filter((item) => item.status === status).length;
  lines.push(
    `${clockAt(run.seconds)}  Done. PASS=${count("success") + count("pass")} WARN=${count("warn")} ERROR=${count("error") + count("fail")} SKIP=${count("skipped")} TOTAL=${results.length}`,
  );
  return lines;
}
