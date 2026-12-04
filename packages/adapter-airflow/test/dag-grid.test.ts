import { describe, expect, test } from "bun:test";
import { createAirflowClient } from "../src/client";
import { createContext } from "../src/context";
import { columnsFor, type DagGrid, dagGrid } from "../src/resources/dag-grid";

const at = (minute: number) =>
  new Date(Date.UTC(2026, 10, 28, 5, minute)).toISOString();

const instance = (run: string, task: string, state: string, mapIndex = -1) => ({
  id: `${run}-${task}-${mapIndex}`,
  task_id: task,
  dag_id: "daily",
  dag_run_id: run,
  map_index: mapIndex,
  state,
  try_number: 2,
  start_date: at(1),
  end_date: at(3),
  duration: 120,
  pool: "dbt",
  operator: "PythonOperator",
});

function server(taskTotal = 0) {
  const requests: { url: URL; body?: Record<string, unknown> }[] = [];
  const fetchFn = (async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/token")
      return Response.json({ access_token: "token" });
    requests.push({
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const path = url.pathname.replace(/^\/api\/v[12]\//, "");
    if (path === "dags/daily/tasks") {
      const v1 = url.pathname.includes("/v1/");
      // Listed out of order, as Airflow lists them by name.
      const tasks = [
        ["publish", []],
        ["extract", ["load"]],
        ["load", ["publish"]],
      ] as const;
      return Response.json({
        tasks: tasks.map(([id, downstream]) => ({
          task_id: id,
          downstream_task_ids: downstream,
          ...(v1
            ? { class_ref: { class_name: "PythonOperator" }, owner: "a" }
            : { operator_name: "PythonOperator" }),
        })),
        total_entries: 3,
      });
    }
    if (path === "dags/daily/dagRuns")
      return Response.json({
        dag_runs: [
          ["r2", "running", at(10), null],
          ["r1", "failed", at(0), at(4)],
        ].map(([id, state, start, end]) => ({
          dag_run_id: id,
          dag_id: "daily",
          state,
          run_type: "scheduled",
          run_after: start,
          start_date: start,
          end_date: end,
        })),
        total_entries: 2,
      });
    if (path.endsWith("taskInstances") || path.endsWith("taskInstances/list")) {
      const all = [
        instance("r1", "extract", "success"),
        instance("r1", "load", "success", 0),
        instance("r1", "load", "failed", 1),
        instance("r1", "load", "success", 2),
        instance("r1", "publish", "upstream_failed"),
        instance("r2", "extract", "running"),
      ];
      return Response.json({
        task_instances: all,
        total_entries: taskTotal || all.length,
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { fetchFn, requests };
}

function connect(apiVersion: "v1" | "v2") {
  const { fetchFn, requests } = server();
  const client = createAirflowClient(
    {
      apiVersion,
      baseUrl: "http://airflow.test",
      username: "user",
      password: "password",
    },
    fetchFn,
  );
  const ask = () =>
    dagGrid.definition.query(
      dagGrid({ dagId: "daily" }).input,
      createContext(client, {} as never),
    ) as Promise<DagGrid>;
  return { ask, requests };
}

describe("a DAG's grid", () => {
  for (const version of ["v1", "v2"] as const)
    test(`on ${version} lists runs oldest first and tasks in the order they run`, async () => {
      const page = await connect(version).ask();
      expect(page.runs.map((run) => run.dagRunId)).toEqual(["r1", "r2"]);
      expect(page.tasks.map((task) => task.taskId)).toEqual([
        "extract",
        "load",
        "publish",
      ]);
      expect(page.runs[0]?.durationMs).toBe(240_000);
    });

  test("a mapped task shows its worst instance and how many there are", async () => {
    const page = await connect("v2").ask();
    expect(page.runs[0]?.tasks.load).toMatchObject({
      state: "failed",
      mapIndex: 1,
      mapped: 3,
      tryNumber: 2,
      pool: "dbt",
    });
  });

  test("a task with no instance in a run is simply not there", async () => {
    const page = await connect("v2").ask();
    expect(page.runs[1]?.tasks.publish).toBeUndefined();
  });

  test("asks Airflow 3 for the instances of these runs in one request", async () => {
    const { ask, requests } = connect("v2");
    await ask();
    const asked = requests.filter((item) =>
      item.url.pathname.endsWith("/dags/daily/dagRuns/~/taskInstances"),
    );
    expect(asked).toHaveLength(1);
    expect(asked[0]?.url.searchParams.get("run_after_gte")).toBe(at(0));
  });

  test("asks Airflow 2 with its batch request, naming the runs", async () => {
    const { ask, requests } = connect("v1");
    await ask();
    expect(
      requests.find((item) => item.url.pathname.endsWith("/list"))?.body,
    ).toMatchObject({
      dag_ids: ["daily"],
      dag_run_ids: ["r2", "r1"],
      page_limit: 100,
      page_offset: 0,
    });
  });

  test("shows fewer runs of a DAG with many tasks", () => {
    expect(columnsFor(6)).toBe(52);
    expect(columnsFor(40)).toBe(25);
    expect(columnsFor(200)).toBe(10);
    expect(columnsFor(0)).toBe(52);
  });
});
