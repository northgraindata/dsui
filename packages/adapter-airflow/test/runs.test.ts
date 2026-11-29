import { describe, expect, test } from "bun:test";
import { createAirflowClient } from "../src/client";
import { createContext } from "../src/context";
import { failingDagCount, fullPoolCount } from "../src/resources/attention";
import { type RunList, runs } from "../src/resources/run-list";

const NOW = Date.UTC(2026, 10, 28, 14);

function server() {
  const requests: { url: URL; body?: unknown }[] = [];
  const fetchFn = (async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/token")
      return Response.json({ access_token: "token" });
    requests.push({
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const path = url.pathname.replace(/^\/api\/v[12]\//, "");
    if (path === "dags/~/dagRuns")
      return Response.json({
        dag_runs: [
          ["running", "2026-11-28T13:50:00Z", null, "manual"],
          ["queued", null, null, "scheduled"],
          [
            "failed",
            "2026-11-28T12:00:00Z",
            "2026-11-28T12:03:00Z",
            "something_new",
          ],
        ].map(([state, start, end, type], index) => ({
          dag_run_id: `run-${index}`,
          dag_id: `dag_${index}`,
          state,
          run_type: type,
          run_after: "2026-11-28T13:55:00Z",
          start_date: start,
          end_date: end,
        })),
        total_entries: Number(url.searchParams.get("state") ? 2 : 31),
      });
    if (path === "dags") {
      const pattern = url.searchParams.get("dag_id_pattern");
      const matches = pattern === "orders" ? ["a_orders", "b_orders"] : [];
      return Response.json({
        dags: matches.map((dag_id) => ({ dag_id, is_paused: false })),
        total_entries: pattern === "dag" ? 240 : pattern ? matches.length : 9,
      });
    }
    if (path === "dags/~/dagRuns/list")
      return Response.json({
        dag_runs: [
          {
            dag_run_id: "run-9",
            dag_id: "b_orders",
            state: "success",
            run_type: "manual",
            run_after: "2026-11-28T13:55:00Z",
          },
        ],
        total_entries: 5,
      });
    if (path === "pools")
      return Response.json({
        pools: [
          { name: "default_pool", slots: 128, running_slots: 4 },
          {
            name: "warehouse",
            slots: 8,
            running_slots: 6,
            queued_slots: 3,
            occupied_slots: 8,
          },
          { name: "closed", slots: 0 },
        ],
        total_entries: 3,
      });
    if (path.endsWith("/clearTaskInstances"))
      return Response.json({ task_instances: [], total_entries: 0 });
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
  const ctx = createContext(client, {} as never);
  const ask = (input: Record<string, unknown> = {}) =>
    runs.definition.query(runs(input).input, ctx) as Promise<RunList>;
  return { ask, client, ctx, requests };
}

const pageRequest = (requests: { url: URL }[]) =>
  requests.find((item) => item.url.searchParams.get("limit") === "25")?.url;

describe("runs of every DAG", () => {
  test("asks Airflow 3 for the newest of the last 24 hours", async () => {
    const { ask, requests } = connect("v2");
    const before = Date.now();
    await ask({ state: "failed", type: "manual" });
    const params = pageRequest(requests)?.searchParams;
    expect(params?.get("order_by")).toBe("-run_after");
    expect(params?.get("state")).toBe("failed");
    expect(params?.get("run_type")).toBe("manual");
    const since = Date.parse(params?.get("run_after_gte") ?? "");
    expect(before - since).toBeGreaterThanOrEqual(86_400_000 - 1000);
    expect(before - since).toBeLessThanOrEqual(86_400_000 + 5000);
  });

  test("counts every state within the type and time range", async () => {
    const { ask, requests } = connect("v2");
    const page = await ask({ type: "manual", range: "7d" });
    expect(page.counts?.state).toEqual({
      "": 31,
      running: 2,
      failed: 2,
      queued: 2,
      success: 2,
    });
    for (const { url } of requests) {
      expect(url.searchParams.get("run_type")).toBe("manual");
      expect(url.searchParams.has("run_after_gte")).toBe(true);
    }
  });

  test("shows how long each run took, or why it has no time yet", async () => {
    const { ask } = connect("v2");
    const [running, queued, failed] = (await ask()).items;
    expect(running?.duration).toMatchObject({
      ms: null,
      since: "2026-11-28T13:50:00Z",
    });
    expect(queued?.duration).toEqual({ ms: null, note: "waiting" });
    expect(queued?.startedAt).toBe("");
    expect(failed?.duration).toEqual({ ms: 180_000 });
    // A type this adapter does not know keeps its own name.
    expect(failed?.typeLabel).toBe("something_new");
    expect(running?.typeLabel).toBe("Manual");
  });

  test("on Airflow 2 leaves out the run type, which its API cannot filter", async () => {
    const { ask, requests } = connect("v1");
    const page = await ask({ type: "manual" });
    expect(page.supports).toEqual(["state", "range"]);
    const params = pageRequest(requests)?.searchParams;
    expect(params?.has("run_type")).toBe(false);
    expect(params?.get("order_by")).toBe("-execution_date");
    expect(params?.has("execution_date_gte")).toBe(true);
  });
});

for (const version of ["v1", "v2"] as const)
  test(`retrying a run on ${version} clears only its failed tasks`, async () => {
    const { client, requests } = connect(version);
    await client.clearFailedTasks("daily", "run-1");
    expect(requests.at(-1)?.url.pathname).toBe(
      `/api/${version}/dags/daily/clearTaskInstances`,
    );
    expect(requests.at(-1)?.body).toEqual({
      dry_run: false,
      only_failed: true,
      reset_dag_runs: true,
      dag_run_id: "run-1",
    });
  });

describe("what the sidebar counts", () => {
  test("active DAGs whose latest run failed", async () => {
    const { ctx, requests } = connect("v2");
    expect(await failingDagCount.definition.query(undefined, ctx)).toBe(9);
    const params = requests.at(-1)?.url.searchParams;
    expect(params?.get("paused")).toBe("false");
    expect(params?.get("last_dag_run_state")).toBe("failed");
  });

  test("nothing on Airflow 2, which cannot filter by the latest run", async () => {
    const { ctx, requests } = connect("v1");
    expect(await failingDagCount.definition.query(undefined, ctx)).toBe(0);
    expect(requests).toHaveLength(0);
  });

  test("pools with no free slot", async () => {
    const { ctx } = connect("v2");
    expect(await fullPoolCount.definition.query(undefined, ctx)).toBe(1);
  });
});

describe("searching runs by DAG", () => {
  for (const [version, since, order] of [
    ["v2", "run_after_gte", "-run_after"],
    ["v1", "execution_date_gte", "-execution_date"],
  ] as const)
    test(`on ${version} asks for the runs of the matching DAGs`, async () => {
      const { ask, requests } = connect(version);
      const page = await ask({ search: "orders", state: "success" });
      expect(page.items.map((run) => run.dagId)).toEqual(["b_orders"]);
      expect(page.total).toBe(5);
      const bodies = requests
        .filter((item) => item.url.pathname.endsWith("/dagRuns/list"))
        .map((item) => item.body as Record<string, unknown>);
      expect(bodies.find((body) => body.page_limit === 25)).toMatchObject({
        dag_ids: ["a_orders", "b_orders"],
        states: ["success"],
        order_by: order,
        page_offset: 0,
        [since]: expect.any(String),
      });
      // One count for each state and one for all of them.
      expect(bodies.filter((body) => body.page_limit === 1)).toHaveLength(5);
    });

  test("hides the run type, which this request cannot filter", async () => {
    const { ask } = connect("v2");
    expect((await ask({ search: "orders" })).supports).toEqual([
      "state",
      "range",
    ]);
  });

  test("asks to narrow instead of leaving DAGs out", async () => {
    const { ask, requests } = connect("v2");
    const page = await ask({ search: "dag" });
    expect(page).toMatchObject({ items: [], total: 0 });
    expect(page.notice).toBe(
      "240 DAGs match. Type more of the name to see their runs.",
    );
    expect(requests).toHaveLength(1);
  });

  test("shows nothing when no DAG matches, without asking for runs", async () => {
    const { ask, requests } = connect("v2");
    const page = await ask({ search: "nothing" });
    expect(page).toMatchObject({ items: [], total: 0 });
    expect(page.notice).toBeUndefined();
    expect(requests).toHaveLength(1);
  });
});
