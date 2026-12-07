import { expect, test } from "bun:test";
import { resourceByKey, resources, select } from "./project";
import { historyOf, latest, plan, resultsOf, runs } from "./runs";

const names = (query: string) =>
  [...(select(query) ?? [])].map((key) => resourceByKey.get(key)?.name).sort();

test("dbt's selection: plus signs, depths, tags and sources", () => {
  expect(names("fct_mrr+1")).toEqual([
    "fct_mrr",
    "rpt_arr_bridge",
    "sem_subscriptions",
  ]);
  expect(names("1+fct_revenue_daily")).toEqual([
    "fct_charges",
    "fct_invoices",
    "fct_revenue_daily",
  ]);
  expect(names("source:stripe.charges+1")).toEqual([
    "stg_stripe__charges",
    "stripe.charges",
  ]);
  expect(select("resource_type:exposure")?.size).toBe(4);
  expect(select("tag:finance")?.size).toBe(
    resources.filter((item) => item.tags.includes("finance")).length,
  );
});

test("no thread runs two nodes at once, and nothing starts before its parent", () => {
  const run = runs.find((item) => item.command === "build" && !item.select);
  if (!run) throw new Error("No full build");
  const results = resultsOf(run);
  for (let thread = 0; thread < run.threads; thread += 1) {
    const lane = results
      .filter((item) => item.thread === thread)
      .sort((a, b) => a.from - b.from);
    for (let index = 1; index < lane.length; index += 1) {
      const before = lane[index - 1];
      expect(lane[index]?.from).toBeGreaterThanOrEqual(
        (before?.from ?? 0) + (before?.seconds ?? 0) - 1e-9,
      );
    }
  }
  const end = new Map(
    results.map((item) => [item.node, item.from + item.seconds]),
  );
  for (const item of results)
    for (const parent of resourceByKey.get(item.node)?.deps ?? [])
      expect(item.from).toBeGreaterThanOrEqual((end.get(parent) ?? 0) - 1e-9);
});

test("what depends on a failed model or test is skipped", () => {
  const run = runs.find(
    (item) => item.status === "error" && item.command === "build",
  );
  if (!run) throw new Error("No failed build");
  const status = new Map(
    resultsOf(run).map((item) => [item.node, item.status]),
  );
  expect(status.get("model.acme.fct_invoices")).toBe("error");
  expect(status.get("model.acme.fct_revenue_daily")).toBe("skipped");
});

test("a test-only plan runs no model", () => {
  expect(plan("test", "dim_customers").models).toEqual([]);
  expect(plan("test", "dim_customers").tests.length).toBeGreaterThan(2);
});

test("a pull request run does not change a model's state", () => {
  for (const found of latest.values()) expect(found.run.target).not.toBe("ci");
  // The three newest production builds failed, with a newer-than-oldest
  // successful pull request run between them.
  const history = historyOf("model.acme.fct_invoices", 3);
  expect(history.map((item) => item.result.status)).toEqual([
    "error",
    "error",
    "error",
  ]);
});
