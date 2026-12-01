import { describe, expect, test } from "bun:test";
import { parseInvocation, parseProject } from "../src/project";
import { catalogView } from "../src/views/catalog";
import { failuresOf, overview } from "../src/views/home";
import { viewOf } from "../src/views/index";
import { runPage } from "../src/views/lists";
import { resourceSelector } from "../src/views/selector";

const read = (name: string) =>
  Bun.file(`${import.meta.dir}/artifacts/${name}`).json();

const view = viewOf({
  project: parseProject(
    await read("manifest.json"),
    await read("catalog.json"),
  ),
  runs: [
    {
      ...parseInvocation(await read("run_results.json")),
      cause: "",
      jobId: "",
      detailed: true,
    },
  ],
  freshness: [],
});
const page = { limit: 25, offset: 0, search: "" };

describe("overview", () => {
  test("leads with what failed and names the skipped models", () => {
    const data = failuresOf(view);
    expect(data.total).toBe(1);
    expect(data.items[0]).toMatchObject({
      title: "assert_amount_not_negative",
      kind: "singular test",
      on: "fct_orders",
      select: "fct_orders+",
    });
    expect(data.also[0]?.path).toBe("/catalog?status=skipped");
  });

  test("says what is running only in dbt Cloud", () => {
    const names = new Map<string, string>();
    expect(overview(view, "local", [], names).running).toBeUndefined();
    expect(overview(view, "push", [], names).running).toBeUndefined();
    expect(overview(view, "cloud", [], names).running).toEqual([]);
  });

  test("counts the latest build by outcome", () => {
    expect(
      overview(view, "local", [], new Map()).build?.summary.map(
        (part) => part.value,
      ),
    ).toEqual([8, 1, 0, 6]);
  });
});

describe("lists", () => {
  test("selects as dbt does", () => {
    const data = catalogView(view, "local");
    const picked = resourceSelector(data.resources).select("+fct_orders");
    expect(
      data.resources
        .filter((item) => picked?.has(item.key))
        .map((item) => item.name)
        .sort(),
    ).toEqual([
      "app.raw_orders",
      "fct_orders",
      "raw_customers",
      "stg_customers",
      "stg_orders",
    ]);
  });

  test("the catalog carries each resource's tests and last result", () => {
    const orders = catalogView(view, "local").resources.find(
      (item) => item.name === "fct_orders",
    );
    expect(orders?.tests).toMatchObject({ total: 4, fail: 1 });
    expect(orders?.last?.status).toBe("success");
    expect(orders?.strip).toHaveLength(1);
  });

  test("divides a run's results", () => {
    const [run] = runPage(view, {
      ...page,
      state: "",
      job: "",
      command: "",
      target: "",
    }).items;
    expect(run?.outcome.label).toBe("8 passed, 1 failed, 6 skipped");
    expect(run?.outcome.segments.map((part) => part.value)).toEqual([8, 1, 6]);
  });
});
