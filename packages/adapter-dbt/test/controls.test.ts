import { describe, expect, test } from "bun:test";
import type { Run } from "../src/data";
import { downstreamOf } from "../src/pages/details";
import { runControls } from "../src/views/controls";
import type { View } from "../src/views/index";

const run = (id: string, change: Partial<Run> = {}): Run => ({
  id,
  command: "build",
  select: "",
  target: "dev",
  threads: 4,
  status: "success",
  startedAt: "2026-01-02T03:04:05Z",
  seconds: 1,
  fullRefresh: false,
  dbtVersion: "1.12.7",
  results: [],
  cause: "Run on the host",
  jobId: "",
  detailed: true,
  ...change,
});
const view = (...runs: Run[]) => ({ runs }) as unknown as View;
const labels = (...args: Parameters<typeof runControls>) =>
  runControls(...args).map((control) => control.label);

describe("what may be done with a run", () => {
  test("retrying is offered only for the latest run, which dbt retries", () => {
    const runs = view(
      run("new", { status: "error" }),
      run("old", { status: "error" }),
    );
    expect(labels(runs, "new", "local")).toEqual([
      "Retry from failure",
      "Run again",
    ]);
    expect(labels(runs, "old", "local")).toEqual(["Run again"]);
    expect(runControls(runs, "new", "local")[0]?.input).toEqual({
      command: "retry",
    });
  });

  test("in dbt Cloud the latest run is each job's own", () => {
    const runs = view(
      run("3", { jobId: "b" }),
      run("2", { jobId: "a", status: "error" }),
    );
    expect(runControls(runs, "2", "cloud")[0]).toMatchObject({
      actionId: "retry-job",
      input: { jobId: "a" },
    });
  });

  test("a run in progress can only be cancelled, and only in dbt Cloud", () => {
    const runs = view(run("1", { status: "running" }));
    expect(labels(runs, "1", "cloud")).toEqual(["Cancel run"]);
    expect(labels(runs, "1", "local")).toEqual([]);
  });

  test("a pushed project runs in CI, so DSUI offers nothing", () => {
    expect(labels(view(run("1", { status: "error" })), "1", "push")).toEqual(
      [],
    );
  });

  test("running again repeats the command with what it selected", () => {
    const runs = view(run("1", { select: "orders+", fullRefresh: true }));
    expect(runControls(runs, "1", "local")[0]?.input).toEqual({
      command: "build",
      select: "orders+",
      target: "dev",
      fullRefresh: true,
    });
  });

  test("a command DSUI cannot start is not offered again locally", () => {
    expect(
      labels(view(run("1", { command: "source freshness" })), "1", "local"),
    ).toEqual([]);
  });
});

test("a resource selects itself and what is below it", () => {
  expect(downstreamOf("model.shop.orders")).toBe("orders+");
  expect(downstreamOf("model.shop.orders.v2")).toBe("orders.v2+");
  expect(downstreamOf("source.shop.app.raw")).toBe("source:app.raw+");
  expect(downstreamOf("exposure.shop.board")).toBe("");
});
