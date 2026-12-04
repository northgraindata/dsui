import { afterAll, describe, expect, test } from "bun:test";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDbtCloudClient } from "../src/client";
import type { DbtContext } from "../src/context";
import { causeOf, latestResults, loadProject } from "../src/data";

const artifacts = `${import.meta.dir}/artifacts`;
const roots: string[] = [];
afterAll(async () => {
  for (const root of roots) await rm(root, { recursive: true, force: true });
});

const emptyBlobs = {
  list: async () => [],
  get: async () => undefined,
  put: async () => undefined,
  delete: async () => undefined,
};

describe("a local project", () => {
  test("reads the target directory, with a run made in a terminal", async () => {
    const root = await mkdtemp(join(tmpdir(), "dsui-dbt-"));
    roots.push(root);
    await cp(artifacts, join(root, "target"), { recursive: true });
    const kept: string[] = [];
    const data = await loadProject({
      config: { method: "local", projectPath: root, executable: "dbt" },
      blobs: {
        ...emptyBlobs,
        put: async (key: string) => {
          kept.push(key);
        },
      },
    } as unknown as DbtContext & never);
    expect(data.project?.name).toBe("shop");
    expect(data.runs).toHaveLength(1);
    // The next dbt command replaces the file, so the run is kept at once.
    expect(kept).toEqual([`runs/${data.runs[0]?.id}/run_results.json`]);
    expect(data.runs[0]).toMatchObject({
      cause: "Run on the host",
      detailed: true,
    });
    expect(data.freshness).toHaveLength(1);
    expect(
      latestResults(data.runs).get("test.shop.assert_amount_not_negative")
        ?.result.status,
    ).toBe("fail");
  });
});

describe("dbt Cloud", () => {
  test("describes the project from the files its runs kept", async () => {
    const asked: string[] = [];
    const server = Bun.serve({
      port: 0,
      fetch: async (request) => {
        const path = new URL(request.url).pathname;
        asked.push(path);
        if (path.endsWith("/runs/"))
          return Response.json({
            data: [
              {
                id: 3,
                job_id: 7,
                status: 3,
                started_at: "2026-11-30T10:00:00Z",
              },
              {
                id: 2,
                job_id: 7,
                status: 20,
                started_at: "2026-11-29T10:00:00Z",
                finished_at: "2026-11-29T10:02:00Z",
              },
              {
                id: 1,
                job_id: 7,
                status: 10,
                started_at: "2026-11-28T10:00:00Z",
                finished_at: "2026-11-28T10:01:00Z",
              },
            ],
          });
        const [, run, name] =
          /\/runs\/(\d+)\/artifacts\/(.+)$/.exec(path) ?? [];
        // The failed run kept results; only the good one kept the rest.
        if (
          name &&
          (run === "1" || (run === "2" && name === "run_results.json"))
        )
          return new Response(Bun.file(`${artifacts}/${name}`));
        return new Response("{}", { status: 404 });
      },
    });
    try {
      const cloud = createDbtCloudClient({
        method: "cloud",
        baseUrl: `http://127.0.0.1:${server.port}`,
        accountId: "1",
        apiToken: "token",
      });
      const ctx = {
        config: {
          method: "cloud",
          baseUrl: `http://127.0.0.1:${server.port}`,
          accountId: "1",
          apiToken: "token",
        },
        cloud,
      } as unknown as DbtContext & never;
      const data = await loadProject(ctx);
      expect(data.project?.name).toBe("shop");
      expect(
        data.runs.map((run) => [run.id, run.status, run.detailed]),
      ).toEqual([
        ["3", "running", false],
        ["2", "error", true],
        ["1", "success", true],
      ]);
      expect(data.runs[1]?.seconds).toBe(120);
      // A finished run's files do not change, so they are asked for once.
      const before = asked.filter((path) =>
        path.includes("/artifacts/"),
      ).length;
      await loadProject(ctx);
      expect(asked.filter((path) => path.includes("/artifacts/"))).toHaveLength(
        before,
      );
    } finally {
      server.stop(true);
    }
  });
});

test("names the line that explains a failure", () => {
  expect(
    causeOf(
      "Database Error in model x\n  000904: SQL compilation error\n  invalid identifier 'A'",
    ),
  ).toBe("invalid identifier 'A'");
});
