/* The catalog, test, run and job lists, one page at a time. */
import { type Page, pageInput, z } from "@northgraindata/dsui-adapter-sdk";
import type { DbtCloudJob } from "../client.js";
import { counts, isBroken, type Run } from "../data.js";
import { commandLine } from "./command.js";
import type { View } from "./index.js";
import {
  duration,
  isActive,
  RESULT_STATE,
  RUN_STATE,
  strip,
} from "./states.js";

const STRIP = 14;

type Paged = { limit: number; offset: number };
const slice = <T>(rows: readonly T[], { limit, offset }: Paged) =>
  rows.slice(offset, offset + limit);

const options = (values: readonly string[]) =>
  [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

export const tally = <T>(
  rows: readonly T[],
  tests: Record<string, (row: T) => boolean>,
) =>
  Object.fromEntries(
    Object.entries(tests).map(([key, test]) => [key, rows.filter(test).length]),
  );

function testCounts(view: View, resource: string) {
  const found = view
    .testsOf(resource)
    .map((test) => view.latest.get(test.key)?.result.status);
  const of = (...states: (string | undefined)[]) =>
    found.filter((status) => states.includes(status)).length;
  return {
    total: found.length,
    pass: of("pass"),
    fail: of("fail", "error"),
    warn: of("warn"),
    skipped: of("skipped"),
    none: of(undefined),
  };
}

export const testListInput = pageInput.extend({
  state: z.string().default(""),
  kind: z.string().default(""),
  severity: z.string().default(""),
  group: z.string().default(""),
});

export function testPage(
  view: View,
  input: z.output<typeof testListInput>,
  /** A pushed project runs in CI, so DSUI cannot start its tests. */
  runnable = false,
) {
  const status = (key: string) => view.latest.get(key)?.result.status;
  const states: Record<string, (test: { key: string }) => boolean> = {
    fail: (test) => ["fail", "error"].includes(status(test.key) ?? ""),
    warn: (test) => status(test.key) === "warn",
    skipped: (test) => status(test.key) === "skipped",
    pass: (test) => status(test.key) === "pass",
    none: (test) => !status(test.key),
  };
  const search = input.search.trim().toLowerCase();
  const matching = view.tests.filter((test) => {
    const resource = view.byKey.get(test.resource);
    return (
      `${test.name} ${resource?.name ?? ""}`.toLowerCase().includes(search) &&
      (!input.kind || test.kind === input.kind) &&
      (!input.severity || test.severity === input.severity) &&
      (!input.group || resource?.group === input.group)
    );
  });
  const order = ["error", "fail", "warn", "skipped", undefined, "pass"];
  const rows = matching
    .filter((test) => !input.state || Boolean(states[input.state]?.(test)))
    .sort(
      (a, b) =>
        order.indexOf(status(a.key)) - order.indexOf(status(b.key)) ||
        a.name.localeCompare(b.name),
    );
  return {
    items: slice(rows, input).map((test) => {
      const found = view.latest.get(test.key);
      const [label, tone] = found
        ? RESULT_STATE[found.result.status]
        : (["Not run", "muted"] as const);
      return {
        key: test.key,
        name:
          test.kind === "singular" || !test.column
            ? test.name
            : `${test.kind} · ${test.column}`,
        note: found?.result.failures ? found.result.message : label,
        on: view.name(test.resource),
        severity: test.severity === "error" ? "Error" : "Warning",
        statusLabel: label,
        statusTone: tone,
        history: strip(view.history(test.key, STRIP)),
        lastRunAt: found?.run.startedAt ?? "",
        select: view.name(test.resource),
        runnable,
      };
    }),
    total: rows.length,
    counts: { state: { "": matching.length, ...tally(matching, states) } },
    choices: {
      kind: options(view.tests.map((test) => test.kind)),
      group: options(
        view.tests.map((test) => view.byKey.get(test.resource)?.group ?? ""),
      ),
    },
  } satisfies Page<unknown>;
}

/** How a run's results divide. */
export function outcomeParts(run: Run) {
  const of = (...states: string[]) =>
    run.results.filter((item) => states.includes(item.status)).length;
  return [
    { label: "passed", tone: "healthy", value: of("success", "pass") },
    {
      label: "failed",
      tone: "unavailable",
      value: run.results.filter(isBroken).length,
    },
    { label: "warned", tone: "warning", value: of("warn") },
    { label: "skipped", tone: "skipped", value: of("skipped") },
  ].filter((part) => part.value > 0);
}

/** The same, said in words. */
export function outcome(run: Run): string {
  if (run.command === "source freshness") return "Source freshness";
  if (run.status === "queued") return "Not started";
  return outcomeParts(run)
    .map((part) => `${part.value} ${part.label}`)
    .join(", ");
}

export const runListInput = pageInput.extend({
  state: z.string().default(""),
  job: z.string().default(""),
  command: z.string().default(""),
  target: z.string().default(""),
});

export function runPage(
  view: View,
  input: z.output<typeof runListInput>,
  jobNames: ReadonlyMap<string, string> = new Map(),
  method: "cloud" | "local" | "push" = "local",
) {
  const cloud = method === "cloud";
  const states: Record<string, (run: Run) => boolean> = {
    error: (run) => run.status === "error",
    active: isActive,
    success: (run) => run.status === "success",
    cancelled: (run) => run.status === "cancelled",
  };
  const search = input.search.trim();
  const matching = view.runs.filter(
    (run) =>
      (!input.job || run.jobId === input.job) &&
      (!input.command || run.command === input.command) &&
      (!input.target || run.target === input.target) &&
      (!search || run.id.startsWith(search)),
  );
  const rows = matching.filter(
    (run) => !input.state || Boolean(states[input.state]?.(run)),
  );
  const shown = slice(rows, input);
  const longest = Math.max(1, ...shown.map((run) => run.seconds * 1000));
  return {
    items: shown.map((run) => {
      const id = run.id.slice(0, 13);
      return {
        id: run.id,
        name: jobNames.get(run.jobId) ?? id,
        detail: (cloud ? [id, run.cause] : [run.cause])
          .filter(Boolean)
          .join(" · "),
        command: run.command ? commandLine(run) : "",
        statusLabel: RUN_STATE[run.status][0],
        statusTone: RUN_STATE[run.status][1],
        outcome:
          run.command === "source freshness"
            ? { label: "Source freshness", segments: [] }
            : run.status === "queued"
              ? { label: "Not started", segments: [] }
              : { label: outcome(run), segments: outcomeParts(run) },
        startedAt: run.status === "queued" ? "" : run.startedAt,
        took: { ms: Math.round(run.seconds * 1000), clock: true },
        longest,
      };
    }),
    total: rows.length,
    counts: { state: { "": matching.length, ...tally(matching, states) } },
    choices: {
      // Only dbt Cloud shows runs that are still going or were cancelled.
      state: [
        { label: "Failed", value: "error", tone: "unavailable" },
        ...(cloud
          ? [
              { label: "In progress", value: "active", tone: "info" },
              { label: "Cancelled", value: "cancelled", tone: "muted" },
            ]
          : []),
        { label: "Succeeded", value: "success", tone: "healthy" },
      ],
      command: options(view.runs.map((run) => run.command)),
      target: options(view.runs.map((run) => run.target)),
      job: [...jobNames].map(([value, label]) => ({ value, label })),
    },
    supports: cloud ? ["state", "job"] : ["state", "command", "target"],
  } satisfies Page<unknown>;
}

export const jobListInput = pageInput;

export function jobPage(
  view: View,
  jobs: readonly DbtCloudJob[],
  input: z.output<typeof jobListInput>,
) {
  const search = input.search.trim().toLowerCase();
  const rows = jobs.filter((job) => job.name.toLowerCase().includes(search));
  return {
    items: slice(rows, input).map((job) => {
      const own = view.runs.filter((run) => run.jobId === job.id);
      const newest = own[0];
      const [label, tone] = newest
        ? RUN_STATE[newest.status]
        : (["No runs", "muted"] as const);
      return {
        id: job.id,
        name: job.name,
        description: job.description ?? "",
        schedule: job.schedule ?? "",
        statusLabel: label,
        statusTone: tone,
        lastRunAt: newest?.startedAt ?? "",
        history: own
          .filter((run) => counts(run))
          .slice(0, STRIP)
          .reverse()
          .map((run) => ({
            label: RUN_STATE[run.status][0],
            tone: RUN_STATE[run.status][1],
            startedAt: run.startedAt,
            durationMs: Math.round(run.seconds * 1000),
          })),
      };
    }),
    total: rows.length,
  } satisfies Page<unknown>;
}
