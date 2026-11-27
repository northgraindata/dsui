import { afterAll, expect, test } from "bun:test";
import { createAdapterInstance } from "@northgraindata/dsui-adapter-sdk";
import { createDbtAdapter } from "../src/adapter";
import { createContext } from "../src/context";
import { dbtHealth } from "../src/health";
import { jobs, projects } from "../src/resources/cloud";
import { dashboard, recentRuns } from "../src/resources/dashboard";
import { runArtifacts, runDetail, runLogs } from "../src/resources/run-detail";
import { runs } from "../src/resources/runs";
import { fakeCloud } from "./fake-cloud";

const cloud = fakeCloud();
afterAll(() => cloud.stop());

async function read<T>(resource: unknown): Promise<T> {
  const instance = await createAdapterInstance(
    createDbtAdapter(),
    cloud.connection,
  );
  const result = await instance.executeResource(resource as never);
  if (result.status !== "success")
    throw new Error(JSON.stringify(result).slice(0, 400));
  return result.data as T;
}

test("a reachable account is healthy apart from its failed newest run", async () => {
  const report = await dbtHealth(
    await createContext(cloud.connection as never),
    {} as never,
  );
  const checks = Object.fromEntries(
    report.checks.map((check) => [check.id, check]),
  );
  expect(checks.account?.detail).toBe("Account Acme");
  expect(checks.runs?.detail).toBe("1 failed of 20 recent runs");
});

test("projects and jobs read numeric states and an object schedule", async () => {
  const listed = await read<{ id: string; state?: string }[]>(projects());
  expect(listed).toHaveLength(130);
  expect(listed[129]).toMatchObject({ id: "130", state: "active" });
  expect(await read(jobs())).toEqual([
    {
      id: "7",
      name: "Nightly",
      project_id: "1",
      schedule: "0 2 * * *",
      state: "active",
    },
  ]);
});

test("runs are the newest first, named statuses, with their cause", async () => {
  const listed = await read<{ id: string; status: string; cause?: string }[]>(
    runs(),
  );
  expect(listed).toHaveLength(250);
  expect(listed[0]).toMatchObject({
    id: "250",
    job_id: "7",
    status: "error",
    cause: "cause of 250",
  });
  const recent = await read<{ id: string; status: string }[]>(recentRuns());
  expect(recent.map((item) => item.id).slice(0, 2)).toEqual(["250", "249"]);
  expect(recent[0]?.status).toBe("Failed");
  expect((await read<{ latestStatus: string }>(dashboard())).latestStatus).toBe(
    "Failed",
  );
});

test("a long history stops at the newest 500 runs", async () => {
  const long = fakeCloud({ runs: 2_600 });
  try {
    const context = await createContext(long.connection as never);
    const listed = await context.cloud?.listRuns();
    expect(listed).toHaveLength(500);
    expect(listed?.[0]?.id).toBe("2600");
  } finally {
    long.stop();
  }
});

test("one run has its status, artifacts by path and logs from its steps", async () => {
  expect(await read(runDetail({ runId: "250" }))).toMatchObject({
    id: "250",
    status: "error",
    cause: "cause of 250",
  });
  expect(await read(runArtifacts({ runId: "250" }))).toEqual([
    { name: "manifest.json" },
    { name: "run_results.json" },
    { name: "compiled/orders.sql" },
  ]);
  expect(await read<{ content: string }>(runLogs({ runId: "250" }))).toEqual({
    content:
      "== Clone git repository\nCloned.\n\n== Invoke dbt with `dbt build`\n1 of 1 ERROR model orders",
  });
});
