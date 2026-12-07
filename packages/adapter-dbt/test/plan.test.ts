import { expect, test } from "bun:test";
import { parseProject } from "../src/project";
import { viewOf } from "../src/views/index";
import { planOf } from "../src/views/plan";
import catalog from "./artifacts/catalog.json";
import manifest from "./artifacts/manifest.json";

const view = viewOf({
  project: parseProject(manifest, catalog),
  runs: [],
  freshness: [],
});

test("a test selected by its own name runs alone", () => {
  const name = view.tests[0]?.name ?? "";
  expect(planOf(view, "test", name)).toEqual({
    known: true,
    models: 0,
    tests: 1,
  });
});

test("a selected model brings the tests on it", () => {
  const plan = planOf(view, "build", "fct_orders");
  expect(plan.models).toBe(1);
  expect(plan.tests).toBeGreaterThan(0);
});

test("a tag that only a test carries selects that test", () => {
  const [first, ...rest] = view.tests;
  if (!first) throw new Error("The artifacts have no test");
  const tagged = { ...view, tests: [{ ...first, tags: ["Slow"] }, ...rest] };
  for (const select of ["tag:slow", "+tag:slow+"])
    expect(planOf(tagged, "test", select)).toEqual({
      known: true,
      models: 0,
      tests: 1,
    });
});

test("a name nothing has matches nothing", () => {
  expect(planOf(view, "build", "absent")).toEqual({
    known: true,
    models: 0,
    tests: 0,
  });
});

test("without a manifest nothing is claimed", () => {
  expect(planOf(viewOf({ runs: [], freshness: [] }), "build", "").known).toBe(
    false,
  );
});
