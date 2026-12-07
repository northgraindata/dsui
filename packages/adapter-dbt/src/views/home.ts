/* Overview: what failed, then freshness and where the time goes. */
import { causeOf, isBroken, type Run } from "../data.js";
import type { View } from "./index.js";
import { serviceOf } from "./resource.js";
import {
  FRESHNESS_STATE,
  isActive,
  nodePath,
  plural,
  RESULT_STATE,
  RUN_STATE,
  runPath,
  strip,
} from "./states.js";

const FAILURES_SHOWN = 3;
const SLOWEST = 5;
const SOURCES = 6;
const STRIP = 14;

const stripOf = (view: View, node: string) => strip(view.history(node, STRIP));

export function failuresOf(view: View) {
  // Models first: a broken model explains the tests and tables below it.
  const broken = [...view.latest]
    .filter(([, found]) => isBroken(found.result))
    .sort(
      ([a], [b]) =>
        Number(view.testByKey.has(a)) - Number(view.testByKey.has(b)),
    );
  const values = [...view.latest];
  const warnings = values.filter(
    ([, found]) => found.result.status === "warn",
  ).length;
  const skipped = values.filter(
    ([key, found]) => view.byKey.has(key) && found.result.status === "skipped",
  ).length;
  const stale = view.freshness.filter((item) => item.status !== "pass").length;
  const also = [
    skipped && {
      label: plural(skipped, "model skipped", "models skipped"),
      path: "/catalog?status=skipped",
    },
    warnings && {
      label: plural(warnings, "test warning"),
      path: "/tests?state=warn",
    },
    stale && {
      label: plural(
        stale,
        "source past its freshness limit",
        "sources past their freshness limit",
      ),
      path: "/catalog?type=source&status=stale",
    },
  ].filter((item): item is { label: string; path: string } => Boolean(item));
  return {
    total: broken.length,
    also,
    items: broken.slice(0, FAILURES_SHOWN).map(([node, { run, result }]) => {
      const test = view.testByKey.get(node);
      const history = view.history(node, 12);
      let streak = 0;
      while (history[streak] && isBroken(history[streak]!.result)) streak += 1;
      return {
        id: node,
        title: view.name(node),
        streak,
        cause: causeOf(result.message),
        kind: test
          ? `${test.kind === "singular" ? "singular" : test.kind} test`
          : "model",
        on: test ? view.name(test.resource) : "",
        runId: run.id,
        startedAt: run.startedAt,
        path: nodePath(node),
        /** What running it again selects: it and everything below it. */
        select: `${view.name(test?.resource ?? node)}+`,
        log: result.message.split("\n"),
        strip: stripOf(view, node),
      };
    }),
  };
}

export function freshnessOf(view: View) {
  const sorted = [...view.freshness].sort(
    (a, b) => Number(a.status === "pass") - Number(b.status === "pass"),
  );
  return {
    checkedAt: view.freshness[0]?.checkedAt ?? "",
    sources: sorted.slice(0, SOURCES).map((check) => {
      const item = view.byKey.get(check.source);
      const [label, tone] = FRESHNESS_STATE[check.status];
      return {
        key: check.source,
        name: view.name(check.source),
        label,
        tone: tone,
        brand: item ? serviceOf(view, item) : undefined,
        loadedAt: check.loadedAt,
        warnHours: check.warnHours,
        path: nodePath(check.source),
      };
    }),
  };
}

const finishedBuild = (run: Run) =>
  run.detailed &&
  run.command === "build" &&
  !isActive(run) &&
  run.status !== "cancelled";

export function latestBuild(view: View) {
  const run = view.runs.find(finishedBuild);
  if (!run) return undefined;
  const count = (...states: string[]) =>
    run.results.filter((item) => states.includes(item.status)).length;
  const [label, tone] = RUN_STATE[run.status];
  return {
    path: runPath(run.id),
    label,
    tone: tone,
    startedAt: run.startedAt,
    total: run.results.length,
    summary: [
      { label: "Succeeded", value: count("success", "pass"), tone: "healthy" },
      { label: "Failed", value: count("error", "fail"), tone: "unavailable" },
      { label: "Warned", value: count("warn"), tone: "warning" },
      { label: "Skipped", value: count("skipped"), tone: "skipped" },
    ],
  };
}

/** The slowest models of the newest full build say where the time goes. */
export function slowest(view: View) {
  const full = view.runs.find((run) => finishedBuild(run) && !run.select);
  return (full?.results ?? [])
    .filter((item) => view.byKey.has(item.node) && item.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, SLOWEST)
    .map((item) => ({
      key: item.node,
      name: view.name(item.node),
      seconds: item.seconds,
      path: nodePath(item.node),
    }));
}

export function runningNow(view: View, jobNames: ReadonlyMap<string, string>) {
  return view.runs.filter(isActive).map((run) => {
    const [label, tone] = RUN_STATE[run.status];
    return {
      id: run.id,
      name: jobNames.get(run.jobId) ?? `Run ${run.id}`,
      label,
      tone: tone,
      cause: run.cause,
      path: runPath(run.id),
    };
  });
}

export function overview(
  view: View,
  method: "cloud" | "local" | "push",
  /** What says which project this is, however it is connected. */
  project: readonly string[],
  jobNames: ReadonlyMap<string, string>,
) {
  const count = (type: string) =>
    view.resources.filter((item) => item.type === type).length;
  return {
    method,
    facts: [
      ...project,
      view.project
        ? `${plural(count("model"), "model")} · ${plural(view.tests.length, "test")} · ${plural(count("source"), "source")}`
        : "No manifest yet",
    ],
    /** When CI last pushed; the page writes the time. */
    lastPushAt: method === "push" ? (view.runs[0]?.startedAt ?? "") : "",
    hasResults: view.runs.some((run) => run.detailed),
    failures: failuresOf(view),
    freshness: freshnessOf(view),
    build: latestBuild(view),
    slowest: slowest(view),
    // Only dbt Cloud says what is running while it runs.
    running: method === "cloud" ? runningNow(view, jobNames) : undefined,
  };
}

export type Overview = ReturnType<typeof overview>;
