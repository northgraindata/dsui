/*
 * `dbt compile`, `docs generate`, `show` and `run-operation` also write
 * run_results.json, with every node "success", over the last build's results
 * (seen with dbt Core 1.12.7, which names the command in `args.which`). None of
 * them says a model was built or a test passed.
 */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createAdapterInstance,
  createMemoryBlobStore,
} from "@northgraindata/dsui-adapter-sdk";
import { createDbtAdapter } from "../src/adapter";
import { describesExecution } from "../src/artifacts";
import { dashboard, recentRuns } from "../src/resources/dashboard";
import { runs } from "../src/resources/runs";

const results = (which: string | undefined, status = "success") => ({
  metadata: {
    invocation_id: `inv-${which}`,
    generated_at: "2026-11-27T12:00:00Z",
  },
  ...(which ? { args: { which } } : {}),
  results: [{ unique_id: "model.p.a", status }],
});

const project = await mkdtemp(join(tmpdir(), "dsui-dbt-"));
await mkdir(join(project, "target"));
afterAll(() => rm(project, { recursive: true, force: true }));
const write = (body: unknown) =>
  writeFile(join(project, "target/run_results.json"), JSON.stringify(body));

async function read<T>(resource: unknown): Promise<T> {
  const instance = await createAdapterInstance(createDbtAdapter(), {
    method: "local",
    projectPath: project,
  });
  const result = await instance.executeResource(resource as never);
  if (result.status !== "success")
    throw new Error(JSON.stringify(result).slice(0, 400));
  return result.data as T;
}

test("only commands that run or test something describe an execution", () => {
  for (const which of ["build", "run", "test", "seed", "snapshot", "retry"])
    expect(describesExecution(results(which))).toBe(true);
  for (const which of ["compile", "generate", "show", "run-operation", "clone"])
    expect(describesExecution(results(which))).toBe(false);
  // An artifact that does not name its command keeps being read.
  expect(describesExecution(results(undefined))).toBe(true);
});

test("a failed build is still a failed run", async () => {
  await write(results("build", "error"));
  expect(await read<unknown[]>(recentRuns())).toMatchObject([
    { status: "Failed" },
  ]);
});

for (const which of ["generate", "compile", "show", "run-operation"])
  test(`results written by ${which} are not reported as a successful run`, async () => {
    await write(results(which));
    expect(await read<unknown[]>(recentRuns())).toEqual([]);
    expect(await read<unknown[]>(runs())).toEqual([]);
    expect(
      (await read<{ latestStatus: string }>(dashboard())).latestStatus,
    ).toBe("No runs");
  });

test("a push of such results is accepted but changes no run", async () => {
  const blobStore = createMemoryBlobStore();
  const instance = await createAdapterInstance(
    createDbtAdapter(),
    { method: "push", pushToken: "t".repeat(32) },
    { blobStore },
  );
  const push = (body: unknown) =>
    instance.runRoute(
      "push-artifact",
      {
        method: "PUT",
        path: "/artifacts/run_results.json",
        params: { name: "run_results.json" },
        query: {},
        headers: {},
        body: new TextEncoder().encode(JSON.stringify(body)),
      },
      { signal: new AbortController().signal },
    );
  const failed = await push(results("build", "error"));
  expect(failed.emissions).toHaveLength(1);
  const generated = await push(results("generate"));
  // CI runs curl with --fail, so the upload itself must not fail the pipeline.
  expect(generated.response.status).toBe(201);
  expect(generated.emissions).toEqual([]);
  const listed = await instance.executeResource(runs() as never);
  expect(listed.status === "success" ? listed.data : listed).toMatchObject([
    { id: "inv-build", status: "error" },
  ]);
  const latest = await instance.executeResource(recentRuns() as never);
  expect(latest.status === "success" ? latest.data : latest).toMatchObject([
    { status: "Failed" },
  ]);
});
