import { describe, expect, test } from "bun:test";
import { createAirflowClient } from "../src/client";
import { createContext } from "../src/context";
import { type DagList, dags } from "../src/resources/dags";

const at = (minute: number) =>
  new Date(Date.UTC(2026, 10, 28, 5, minute)).toISOString();

/** Answers as the specification describes each endpoint the DAG list uses. */
function server() {
  const requests: URL[] = [];
  const fetchFn = (async (input: URL | string) => {
    const url = new URL(String(input));
    if (url.pathname === "/auth/token")
      return Response.json({ access_token: "token" });
    requests.push(url);
    const path = url.pathname.replace(/^\/api\/v[12]\//, "");
    if (path === "dagTags")
      return Response.json({ tags: ["core", "finance"], total_entries: 2 });
    if (path === "dags") {
      const paused = url.searchParams.get("paused");
      const latest = url.searchParams.get("last_dag_run_state");
      return Response.json({
        dags: [
          {
            dag_id: "daily",
            is_paused: false,
            owners: ["data", "finance"],
            tags: [{ name: "finance" }, { name: "core" }],
            next_dagrun_run_after: at(59),
            next_dagrun_create_after: at(59),
          },
        ],
        total_entries: latest === "failed" ? 3 : paused === "true" ? 4 : 40,
      });
    }
    if (path === "dags/daily/dagRuns")
      return Response.json({
        // Newest first, as the request asks.
        dag_runs: [
          ["b", "running", at(10), null],
          ["a", "failed", at(0), at(2)],
        ].map(([id, state, start, end]) => ({
          dag_run_id: id,
          dag_id: "daily",
          state,
          run_type: "scheduled",
          start_date: start,
          end_date: end,
        })),
        total_entries: 2,
      });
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
  const ask = (input: Record<string, unknown> = {}) =>
    dags.definition.query(
      dags(input).input,
      createContext(client, {} as never),
    ) as Promise<DagList>;
  return { ask, requests };
}

const listRequest = (requests: URL[]) =>
  requests.find(
    (url) =>
      url.pathname.endsWith("/dags") && url.searchParams.get("limit") === "25",
  );

describe("the DAG list", () => {
  test("gives each DAG its recent runs, oldest first", async () => {
    const { ask } = connect("v2");
    const page = await ask();
    const [row] = page.items;
    expect(row?.history.map((run) => [run.state, run.durationMs])).toEqual([
      ["failed", 120_000],
      ["running", null],
    ]);
    expect(row).toMatchObject({
      statusLabel: "Running",
      statusTone: "info",
      tags: ["finance", "core"],
      lastRunAt: at(10),
      nextRunAt: at(59),
    });
  });

  test("sends Airflow 3 every filter and the order", async () => {
    const { ask, requests } = connect("v2");
    await ask({
      status: "active",
      latest: "failed",
      tag: "core",
      owner: "data",
      sort: "recent",
    });
    expect(
      Object.fromEntries(listRequest(requests)?.searchParams ?? []),
    ).toEqual({
      limit: "25",
      offset: "0",
      order_by: "-last_run_start_date",
      paused: "false",
      last_dag_run_state: "failed",
      tags: "core",
      owners: "data",
    });
  });

  test("counts each segment within the search, tag and owner", async () => {
    const { ask, requests } = connect("v2");
    const page = await ask({ tag: "core", status: "paused" });
    expect(page.counts).toEqual({
      status: { "": 40, active: 40, paused: 4 },
      latest: { failed: 3, running: 40 },
    });
    for (const url of requests.filter(
      (url) => url.searchParams.get("limit") === "1",
    ))
      expect(url.searchParams.get("tags")).toBe("core");
  });

  test("offers the tags Airflow lists and the owners its DAGs name", async () => {
    const { ask } = connect("v2");
    expect((await ask()).choices).toEqual({
      tag: ["core", "finance"],
      owner: ["data", "finance"],
    });
  });

  test("on Airflow 2 offers only what its API can filter", async () => {
    const { ask, requests } = connect("v1");
    const page = await ask({ latest: "failed", owner: "data", sort: "recent" });
    expect(page.supports).toEqual(["status", "tag"]);
    expect(page.counts?.latest).toBeUndefined();
    expect(page.choices?.owner).toBeUndefined();
    const params = listRequest(requests)?.searchParams;
    expect(params?.get("order_by")).toBe("dag_id");
    expect(params?.has("last_dag_run_state")).toBe(false);
    expect(params?.has("owners")).toBe(false);
  });
});
