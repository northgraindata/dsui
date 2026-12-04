import { expect, test } from "bun:test";
import { parseInvocation, parseProject } from "../src/project";
import { viewOf } from "../src/views/index";
import { resourceView } from "../src/views/resource";
import catalog from "./artifacts/catalog.json";
import manifest from "./artifacts/manifest.json";
import results from "./artifacts/run_results.json";

const view = viewOf({
  project: parseProject(manifest, catalog),
  runs: [
    {
      ...parseInvocation(results),
      cause: "Run on the host",
      jobId: "",
      detailed: true,
    },
  ],
  freshness: [],
});
const keyOf = (name: string) =>
  view.resources.find((item) => item.name === name)?.key ?? "";

test("a resource page counts what depends on it", () => {
  const page = resourceView(view, keyOf("fct_orders"));
  expect(page.directDownstream).toBeGreaterThan(0);
  expect(page.totalDownstream).toBeGreaterThanOrEqual(page.directDownstream);
  expect(page.exposures.map((item) => item.name)).toEqual([
    "finance_dashboard",
  ]);
  expect(page.relation).toBe("shop.main.fct_orders");
});

test("a skipped model names the model above that failed, only when one did", () => {
  const page = resourceView(view, keyOf("dim_customers"));
  expect(page.last?.status).toBe("skipped");
  // What stopped it here is a failed test, which is no model.
  expect(page.blocker).toBeUndefined();
});

test("states carry the SDK's names, which color them", () => {
  const page = resourceView(view, keyOf("fct_orders"));
  expect(page.state.tone).toBe("healthy");
  expect(page.tests.map((item) => item.tone)).toContain("healthy");
});
