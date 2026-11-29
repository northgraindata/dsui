import { describe, expect, test } from "bun:test";
import type { AirflowClient, DagRun } from "../src/context";
import { createContext } from "../src/context";
import {
  causeLine,
  homeFailures,
  homeHealth,
  homeHours,
  homeRunning,
} from "../src/resources/home";

const ctx = (client: Partial<AirflowClient>) =>
  createContext(client as AirflowClient, {} as never);
const query = (resource: any, context: unknown) =>
  resource.definition.query(resource().input, context);

const run = (dagId: string, state: string, hoursAgo: number, minutes = 5) => {
  const start = Date.now() - hoursAgo * 3_600_000;
  return {
    dagId,
    dagRunId: `${dagId}-${hoursAgo}`,
    state,
    runType: "scheduled",
    logicalDate: "",
    runAfter: new Date(start).toISOString(),
    startDate: new Date(start).toISOString(),
    endDate:
      state === "running"
        ? ""
        : new Date(start + minutes * 60_000).toISOString(),
    note: "",
  } as DagRun;
};

describe("the line that explains a failure", () => {
  test("is the last one naming an error", () => {
    expect(
      causeLine([
        "INFO starting",
        "ERROR relation orders does not exist",
        "INFO cleaning up",
      ]),
    ).toBe("ERROR relation orders does not exist");
  });

  test("passes over Airflow's own notice that the task failed", () => {
    expect(
      causeLine(["KeyError: 'amount'", "ERROR Task failed with exit code 1"]),
    ).toBe("KeyError: 'amount'");
  });

  test("falls back to the last line that says anything", () => {
    expect(causeLine(["INFO one", "INFO two", ""])).toBe("INFO two");
    expect(causeLine([])).toBe("");
  });
});

describe("failures", () => {
  const history = [
    run("daily", "success", 50),
    run("daily", "failed", 26),
    run("daily", "failed", 2),
  ];
  const client: Partial<AirflowClient> = {
    dagFilters: ["latest"],
    listDagPage: async () => ({
      total: 7,
      items: [{ dagId: "daily", name: "daily" } as never],
    }),
    listRunsOfDags: async () => ({
      total: 3,
      items: [...history].reverse(),
    }),
    listTaskInstances: async () => [
      { taskId: "extract", state: "success" } as never,
      {
        taskId: "load",
        state: "failed",
        operator: "SQLExecuteQueryOperator",
        tryNumber: 3,
        maxTries: 2,
        mapIndex: -1,
        startDate: "2026-11-28T10:00:00Z",
      } as never,
    ],
    getTaskLog: async () => [{ timestamp: "", event: "ERROR no such table" }],
  };

  test("show the failed task, its streak and its log", async () => {
    const data = await query(homeFailures, ctx(client));
    expect(data.total).toBe(7);
    expect(data.title).toBe("Failing now");
    expect(data.items[0]).toMatchObject({
      title: "daily",
      streak: 2,
      cause: "ERROR no such table",
      detail: "task load · SQLExecuteQueryOperator · try 3 of 3",
      log: ["ERROR no such table"],
      record: { dagId: "daily", dagRunId: "daily-2" },
    });
    expect(data.items[0].history.map((item: any) => item.tone)).toEqual([
      "healthy",
      "unavailable",
      "unavailable",
    ]);
  });

  test("stay listed when a log cannot be read", async () => {
    const data = await query(
      homeFailures,
      ctx({
        ...client,
        getTaskLog: async () => {
          throw new Error("log gone");
        },
      }),
    );
    expect(data.items[0].cause).toBe("The log could not be read.");
  });

  test("on Airflow 2 are the DAGs whose newest run of the day failed", async () => {
    const data = await query(
      homeFailures,
      ctx({
        ...client,
        dagFilters: [],
        listRunPage: async ({ state }) =>
          state === "failed"
            ? {
                total: 2,
                items: [run("daily", "failed", 2), run("daily", "failed", 3)],
              }
            : { total: 0, items: [] },
      }),
    );
    expect(data.title).toBe("Failed in the last 24 hours");
    expect(data.total).toBe(1);
  });
});

test("runs are counted into the last 24 hours", async () => {
  const data = await query(
    homeHours,
    ctx({
      listRunPage: async ({ state, offset }) => {
        const items =
          state === "failed"
            ? [run("a", "failed", 1)]
            : [run("a", "success", 1), run("b", "success", 3)];
        return { total: items.length, items: offset ? [] : items };
      },
    }),
  );
  expect(data.hours).toHaveLength(24);
  const sum = (key: "succeeded" | "failed") =>
    data.hours.reduce((total: number, hour: any) => total + hour[key], 0);
  expect([sum("succeeded"), sum("failed")]).toEqual([2, 1]);
});

test("a running DAG is shown beside how long it usually takes", async () => {
  const data = await query(
    homeRunning,
    ctx({
      listRunPage: async () => ({
        total: 1,
        items: [run("daily", "running", 0.1)],
      }),
      listRunsOfDags: async () => ({
        total: 3,
        items: [4, 6, 20].map((minutes, at) =>
          run("daily", "success", at + 1, minutes),
        ),
      }),
    }),
  );
  expect(data.count).toBe(1);
  expect(data.items[0]).toMatchObject({
    title: "daily",
    atLabel: "since",
    detail: "usually 6 min",
    pill: { label: "Running", tone: "info" },
  });
});

test("health is stated only as Airflow reports it", async () => {
  const facts = await query(
    homeHealth,
    ctx({
      getHealth: async () => [
        { id: "scheduler", status: "healthy" },
        { id: "triggerer", status: "unhealthy" },
      ],
    }),
  );
  expect(facts[0].facts).toEqual([
    { kind: "health", label: "Scheduler", tone: "healthy" },
    { kind: "health", label: "Triggerer unhealthy", tone: "unavailable" },
  ]);
});
