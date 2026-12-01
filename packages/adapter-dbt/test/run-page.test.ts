import { describe, expect, test } from "bun:test";
import type { Run } from "../src/data";
import { parseInvocation, parseProject } from "../src/project";
import { runFailures, runHeader, runResults } from "../src/views/details";
import { viewOf } from "../src/views/index";
import { runPage } from "../src/views/lists";
import catalog from "./artifacts/catalog.json";
import manifest from "./artifacts/manifest.json";
import results from "./artifacts/run_results.json";

const newest: Run = {
  ...parseInvocation(results),
  cause: "Run on the host",
  jobId: "",
  detailed: true,
};
const slow = newest.results.find((item) => item.status === "success");
/** The same command an hour earlier, when one node was much faster. */
const earlier: Run = {
  ...newest,
  id: "earlier-run",
  startedAt: "2026-01-01T00:00:00Z",
  results: newest.results,
};
const later: Run = {
  ...newest,
  results: newest.results.map((item) =>
    item.node === slow?.node ? { ...item, seconds: item.seconds + 30 } : item,
  ),
};
const view = viewOf({
  project: parseProject(manifest, catalog),
  runs: [later, earlier],
  freshness: [],
});
const query = {
  id: later.id,
  limit: 100,
  offset: 0,
  search: "",
  state: "",
  order: "",
};
const list = {
  limit: 25,
  offset: 0,
  search: "",
  state: "",
  job: "",
  command: "",
  target: "",
};

describe("one run", () => {
  test("is named by its id, with its command beside it", () => {
    const header = runHeader(view, later.id, new Map());
    expect(header.name).toBe(later.id.slice(0, 13));
    expect(header.command).toStartWith("dbt build");
    expect(header.outcome?.label).toBe("8 passed, 1 failed, 6 skipped");
  });

  test("says each failure with the way to what failed", () => {
    expect(runFailures(view, later.id)).toMatchObject([
      {
        title: "assert_amount_not_negative failed its test",
        link: "Open test",
      },
    ]);
  });

  test("puts failures first and finds what got slower", () => {
    expect(runResults(view, query).items[0]?.statusLabel).toBe("Fail");
    const slower = runResults(view, { ...query, state: "slower" });
    expect(slower.items.map((item) => item.node)).toEqual([slow?.node ?? ""]);
    expect(slower.items[0]?.change).toBe("+30.0s");
  });

  test("offers no comparison without an earlier run of the command", () => {
    const first = runResults(view, { ...query, id: earlier.id });
    expect(first.choices.state.map((choice) => choice.value)).not.toContain(
      "slower",
    );
  });
});

describe("the runs list", () => {
  test("shows runs in progress and cancelled ones only for dbt Cloud", () => {
    const states = (method: "cloud" | "local" | "push") =>
      runPage(view, list, new Map(), method).choices.state.map(
        (choice) => choice.value,
      );
    expect(states("local")).toEqual(["error", "success"]);
    expect(states("push")).toEqual(["error", "success"]);
    expect(states("cloud")).toEqual([
      "error",
      "active",
      "cancelled",
      "success",
    ]);
  });
});
