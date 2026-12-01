/* One resource, one test and one run. */
import type { HeaderFact } from "@northgraindata/dsui-adapter-sdk";
import { pageInput, z } from "@northgraindata/dsui-adapter-sdk";
import { exactDuration } from "@northgraindata/dsui-adapter-sdk/components/ui/record-format";
import { causeOf, isBroken, type Run } from "../data.js";
import type { DataTest, Resource, Result } from "../project.js";
import { commandLine } from "./command.js";
import type { View } from "./index.js";
import { outcome, outcomeParts, tally } from "./lists.js";
import {
  duration,
  isActive,
  nodePath,
  plural,
  RESULT_STATE,
  RUN_STATE,
  runPath,
} from "./states.js";

const HISTORY = 20;

/** Everything above or below a resource. */
export function reachOf(view: View, key: string, way: "up" | "down") {
  const children = new Map<string, string[]>();
  if (way === "down")
    for (const item of view.resources)
      for (const dep of item.deps)
        children.set(dep, [...(children.get(dep) ?? []), item.key]);
  const found = new Set<string>();
  const waiting = [key];
  for (let next = waiting.pop(); next; next = waiting.pop())
    for (const other of way === "up"
      ? (view.byKey.get(next)?.deps ?? [])
      : (children.get(next) ?? []))
      if (!found.has(other)) {
        found.add(other);
        waiting.push(other);
      }
  return found;
}

export function resourceOf(view: View, key: string): Resource {
  const found = view.byKey.get(key);
  if (!found) throw new Error(`The project has no resource ${key}.`);
  return found;
}

export function testOf(view: View, key: string): DataTest {
  const found = view.testByKey.get(key);
  if (!found) throw new Error(`The project has no test ${key}.`);
  return found;
}

export function runOf(view: View, id: string): Run {
  const found = view.runs.find((run) => run.id === id);
  if (!found) throw new Error(`Run ${id} is not in the history.`);
  return found;
}

/** What one resource is, as label and value pairs. */
export function testHistory(view: View, node: string) {
  return view.history(node, HISTORY).map(({ run, result }) => ({
    id: run.id,
    run: run.id.slice(0, 13),
    statusLabel: RESULT_STATE[result.status][0],
    statusTone: RESULT_STATE[result.status][1],
    startedAt: run.startedAt,
    // A skipped test counted nothing; a passing one counted no failing row.
    failing: result.status === "skipped" ? "—" : String(result.failures ?? 0),
  }));
}

export function testHeader(view: View, key: string) {
  const test = testOf(view, key);
  const found = view.latest.get(key);
  const [label, tone] = found
    ? RESULT_STATE[found.result.status]
    : (["Not run", "muted"] as const);
  const resource = view.name(test.resource);
  const facts: HeaderFact[] = [
    { kind: "state", label, tone },
    {
      kind: "text",
      label: `${resource}${test.column ? `.${test.column}` : ""}`,
      path: nodePath(test.resource),
    },
    {
      kind: "text",
      label: `Severity: ${test.severity === "error" ? "error" : "warning"}`,
    },
    { kind: "text", label: test.path },
  ];
  return { name: test.name, facts, resource, resourceKey: test.resource };
}

/** The latest trouble, said once above the history; nothing when it passed. */
export function testTrouble(view: View, key: string) {
  const found = view.latest.get(testOf(view, key).key);
  if (!found || found.result.status === "pass") return [];
  const { result, run } = found;
  return [
    {
      title: result.failures
        ? plural(result.failures, "failing row")
        : RESULT_STATE[result.status][0],
      message: result.message || causeOf(result.message),
      run: runPath(run.id),
      tone:
        result.status === "warn"
          ? "warning"
          : result.status === "skipped"
            ? "info"
            : "unavailable",
    },
  ];
}

export function testSql(view: View, key: string) {
  const test = testOf(view, key);
  return [
    {
      sql:
        test.compiledSql ||
        "dbt has not compiled this test in the manifest read here. Run dbt compile or dbt build.",
    },
  ];
}

export function runHeader(
  view: View,
  id: string,
  jobNames: ReadonlyMap<string, string>,
) {
  const run = runOf(view, id);
  const facts: HeaderFact[] = [
    {
      kind: "state",
      label: RUN_STATE[run.status][0],
      tone: RUN_STATE[run.status][1],
    },
  ];
  const say = (label: string, at?: string) =>
    facts.push({ kind: "text", label, ...(at ? { at } : {}) });
  if (run.cause) say(run.cause);
  if (run.target) say(`Target ${run.target}`);
  if (run.status !== "queued") say("Started", run.startedAt);
  if (run.seconds) say(`Duration ${exactDuration(run.seconds * 1000)}`);
  return {
    id: run.id,
    name: jobNames.get(run.jobId) ?? run.id.slice(0, 13),
    facts,
    command: run.command ? commandLine(run) : "",
    outcome: run.results.length
      ? { label: outcome(run), segments: outcomeParts(run) }
      : undefined,
    active: ["queued", "starting", "running"].includes(run.status),
  };
}

const SHOWN_FAILURES = 3;

/** The first failures, said in full above the details. */
export function runFailures(view: View, id: string) {
  const broken = runOf(view, id).results.filter(isBroken);
  return broken.slice(0, SHOWN_FAILURES).map((result, at) => {
    const test = view.testByKey.has(result.node);
    const known = test || view.byKey.has(result.node);
    const left = broken.length - SHOWN_FAILURES;
    return {
      node: result.node,
      title: `${view.name(result.node)} ${result.status === "fail" ? "failed its test" : "failed"}${
        at === SHOWN_FAILURES - 1 && left > 0
          ? ` · ${left} more in Results`
          : ""
      }`,
      message: result.message,
      link: test ? "Open test" : "Open model",
      path: known ? nodePath(result.node) : "",
    };
  });
}

/** The newest earlier run of the same command, to compare durations with. */
function previousOf(view: View, run: Run) {
  return view.runs.find(
    (other) =>
      other.detailed &&
      other.startedAt < run.startedAt &&
      other.command === run.command &&
      other.select === run.select &&
      !isActive(other) &&
      other.status !== "cancelled",
  );
}

export const runResultsInput = pageInput.extend({
  id: z.string(),
  state: z.string().default(""),
  order: z.string().default(""),
});

const RANK = ["error", "fail", "warn", "skipped", "success", "pass"];
/** Slower by more than this, and by a quarter, is worth a look. */
const SLOWER_SECONDS = 3;

export function runResults(
  view: View,
  input: z.output<typeof runResultsInput>,
) {
  const run = runOf(view, input.id);
  const previous = previousOf(view, run);
  const before = new Map(
    previous?.results.map((result) => [result.node, result.seconds]),
  );
  const change = (result: Result) => {
    const was = before.get(result.node);
    return was && result.seconds ? result.seconds - was : 0;
  };
  const states: Record<string, (result: Result) => boolean> = {
    bad: isBroken,
    warn: (result) => result.status === "warn",
    skipped: (result) => result.status === "skipped",
    slower: (result) =>
      change(result) > SLOWER_SECONDS &&
      change(result) > (before.get(result.node) ?? 0) * 0.25,
  };
  const search = input.search.trim().toLowerCase();
  const matching = run.results.filter((result) =>
    view.name(result.node).toLowerCase().includes(search),
  );
  const rows = matching
    .filter((result) => !input.state || Boolean(states[input.state]?.(result)))
    .sort((a, b) =>
      input.order === "slowest"
        ? b.seconds - a.seconds
        : RANK.indexOf(a.status) - RANK.indexOf(b.status) || a.from - b.from,
    );
  return {
    items: rows
      .slice(input.offset, input.offset + input.limit)
      .map((result) => {
        const delta = change(result);
        const [label, tone] = RESULT_STATE[result.status];
        return {
          node: result.node,
          name: view.name(result.node),
          kind: view.byKey.get(result.node)?.type ?? "test",
          result:
            isBroken(result) || result.status === "warn"
              ? `${label}: ${causeOf(result.message)}`
              : label,
          took: result.seconds ? `${result.seconds.toFixed(1)}s` : "—",
          change:
            Math.abs(delta) >= 1
              ? `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(1)}s`
              : "—",
          statusLabel: label,
          statusTone: tone,
          path:
            view.byKey.has(result.node) || view.testByKey.has(result.node)
              ? nodePath(result.node)
              : "",
        };
      }),
    total: rows.length,
    counts: { state: { "": matching.length, ...tally(matching, states) } },
    choices: {
      state: [
        { label: "Failed", value: "bad", tone: "unavailable" },
        { label: "Warned", value: "warn", tone: "warning" },
        { label: "Skipped", value: "skipped", tone: "skipped" },
        ...(previous
          ? [{ label: "Slower than before", value: "slower", tone: "warning" }]
          : []),
      ],
    },
    ...(previous
      ? { note: `Changes are against run ${previous.id.slice(0, 13)}.` }
      : {}),
  };
}

/** The run's nodes on its threads, for the timeline. */
export function runTimeline(view: View, id: string) {
  const run = runOf(view, id);
  const ran = run.results.filter((result) => result.status !== "skipped");
  // Parsing comes before the first node, so the axis starts with that node.
  const first = ran.length ? Math.min(...ran.map((result) => result.from)) : 0;
  return {
    threads: run.threads,
    seconds: Math.max(
      0,
      ...ran.map((result) => result.from - first + result.seconds),
    ),
    nodes: ran.map((result) => ({
      node: result.node,
      name: view.name(result.node),
      thread: result.thread,
      from: result.from - first,
      seconds: result.seconds,
      tone: RESULT_STATE[result.status][1],
      status: RESULT_STATE[result.status][0],
      isTest: view.testByKey.has(result.node),
      message: isBroken(result) ? causeOf(result.message) : "",
      path:
        view.byKey.has(result.node) || view.testByKey.has(result.node)
          ? nodePath(result.node)
          : "",
    })),
  };
}
