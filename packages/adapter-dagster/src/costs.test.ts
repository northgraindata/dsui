import { describe, expect, test } from "bun:test";
import {
  costUsageSchema,
  costWorkloadsSchema,
} from "@northgraindata/dsui-adapter-sdk";
import {
  type DagsterRunUsage,
  rangeSeconds,
  usageFromRuns,
  workloadsFromRuns,
} from "./costs.js";

const range = { from: "2026-12-01", to: "2026-12-02" };
const at = (iso: string) => Date.parse(iso) / 1_000;

const run = (
  jobName: string,
  start: string,
  steps: number,
  materializations: number,
): DagsterRunUsage => ({
  runId: `${jobName}-${start}`,
  jobName,
  startTime: at(start),
  repositoryOrigin: { repositoryLocationName: "analytics" },
  stepStats: Array.from({ length: steps }, () => ({ startTime: 1 })),
  assetMaterializations: Array.from({ length: materializations }, () => ({
    timestamp: "1",
  })),
});

describe("Dagster+ costs", () => {
  const runs = [
    run("daily", "2026-12-01T01:00:00Z", 3, 3),
    run("daily", "2026-12-01T23:00:00Z", 1, 5),
    run("hourly", "2026-12-02T00:00:00Z", 2, 0),
    run("old", "2026-11-30T23:59:59Z", 9, 9),
  ];

  test("counts a materializing step once, per UTC day", () => {
    const usage = costUsageSchema.parse(usageFromRuns(runs, range));
    expect(usage.status === "ok" && usage.records).toEqual([
      {
        day: "2026-12-01",
        resource: "analytics",
        category: "orchestration",
        unit: "dagster-credit",
        quantity: 8,
      },
      {
        day: "2026-12-02",
        resource: "analytics",
        category: "orchestration",
        unit: "dagster-credit",
        quantity: 2,
      },
    ]);
  });

  test("shares a code location between its jobs", () => {
    const workloads = costWorkloadsSchema.parse(
      workloadsFromRuns(runs, range, 10),
    );
    expect(workloads.map((w) => [w.name, w.share, w.runs])).toEqual([
      ["daily", 0.8, 2],
      ["hourly", 0.2, 1],
    ]);
  });

  test("covers the whole last day", () => {
    expect(rangeSeconds(range)).toEqual({
      after: at("2026-12-01T00:00:00Z"),
      before: at("2026-12-03T00:00:00Z"),
    });
  });
});
