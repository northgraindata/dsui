import { describe, expect, test } from "bun:test";
import { parseFreshness, parseInvocation, parseProject } from "../src/project";

/* Written by dbt 1.12.7 with dbt-duckdb for a small project with one failure. */
const read = (name: string) =>
  Bun.file(`${import.meta.dir}/artifacts/${name}`).json();

const project = parseProject(
  await read("manifest.json"),
  await read("catalog.json"),
);
const find = (name: string) => {
  const found = project.resources.find((item) => item.name === name);
  if (!found) throw new Error(`no resource ${name}`);
  return found;
};

describe("project", () => {
  test("lists every kind of resource and keeps tests apart", () => {
    expect(project.name).toBe("shop");
    const kinds = project.resources.reduce<Record<string, number>>(
      (count, item) => {
        count[item.type] = (count[item.type] ?? 0) + 1;
        return count;
      },
      {},
    );
    expect(kinds).toEqual({
      model: 6,
      seed: 2,
      snapshot: 1,
      source: 1,
      exposure: 1,
    });
    expect(project.tests).toHaveLength(5);
    expect(project.overview).toContain("The shop's models.");
  });

  test("takes columns from the warehouse and words from the project", () => {
    const orders = find("fct_orders");
    expect(orders.columns.map((column) => column.name)).toEqual([
      "order_id",
      "customer_id",
      "amount",
      "ordered_at",
      "email",
    ]);
    expect(orders.columns[0]).toEqual({
      name: "order_id",
      type: "INTEGER",
      description: "The order's id.",
    });
    expect(orders).toMatchObject({
      group: "marts",
      materialized: "incremental",
      owner: "finance",
      description:
        "Paid orders, one row each. See An order counts once it is paid..",
    });
    expect(orders.sql).toContain("{{ ref('stg_orders') }}");
    expect(orders.compiledSql).toContain('"shop"."main"."stg_orders"');
    expect(find("app.raw_orders").group).toBe("sources/app");
    expect(find("finance_dashboard").owner).toBe("Finance");
  });

  test("attaches a test to what it checks, with its failing-rows query", () => {
    const kinds = Object.fromEntries(
      project.tests.map((item) => [item.kind, item]),
    );
    expect(kinds.relationships?.resource).toBe("model.shop.fct_orders");
    expect(kinds.relationships?.column).toBe("customer_id");
    expect(kinds.singular?.resource).toBe("model.shop.fct_orders");
    expect(kinds.singular?.compiledSql).toContain("where amount < 0");
    expect(
      project.tests.find((item) => item.column === "email")?.severity,
    ).toBe("warn");
  });
});

describe("results", () => {
  test("reads a build with its threads, timing and statuses", async () => {
    const run = parseInvocation(await read("run_results.json"));
    expect(run).toMatchObject({ command: "build", status: "error" });
    expect(run.results).toHaveLength(15);
    const failed = run.results.find((item) => item.status === "fail");
    expect(failed).toMatchObject({
      node: "test.shop.assert_amount_not_negative",
      message: "Got 1 result, configured to fail if != 0",
      failures: 1,
    });
    expect(
      run.results.filter((item) => item.status === "skipped"),
    ).toHaveLength(6);
    for (const item of run.results) {
      expect(item.thread).toBeGreaterThanOrEqual(1);
      expect(item.from).toBeLessThanOrEqual(run.seconds + 5);
    }
  });

  test("reads source freshness with its limits", async () => {
    const [source] = parseFreshness(await read("sources.json"));
    expect(source).toMatchObject({
      source: "source.shop.app.raw_orders",
      status: "error",
      warnHours: 6,
      errorHours: 12,
      loadedAt: "2026-11-04T13:00:00+00:00",
    });
  });
});
