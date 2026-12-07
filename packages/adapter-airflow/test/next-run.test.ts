import { expect, test } from "bun:test";
import { createAirflowClient } from "../src/client";

const NEXT = "2026-11-29T05:00:00Z";

/** A DAG as each version's API specification describes it. */
const answers = (dag: object) =>
  (async (input: URL | string) => {
    const url = new URL(String(input));
    return url.pathname === "/auth/token"
      ? Response.json({ access_token: "token" })
      : Response.json({
          dags: [{ dag_id: "daily", is_paused: false, ...dag }],
          total_entries: 1,
        });
  }) as typeof fetch;

for (const [version, apiVersion, field] of [
  ["3", "v2", "next_dagrun_run_after"],
  ["2.10", "v1", "next_dagrun_create_after"],
] as const)
  test(`reads when Airflow ${version} will run a DAG next`, async () => {
    const client = createAirflowClient(
      {
        apiVersion,
        baseUrl: "http://airflow.test",
        username: "user",
        password: "password",
      },
      answers({ [field]: NEXT }),
    );
    const page = await client.listDagPage({
      limit: 25,
      offset: 0,
      search: "",
    });
    expect(page.items[0]?.nextRun).toBe(NEXT);
  });
