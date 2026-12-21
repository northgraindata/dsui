import { describe, expect, it } from "bun:test";
import {
  costFindingsSchema,
  costUsageSchema,
  costWorkloadsSchema,
} from "@northgraindata/dsui-adapter-sdk";
import { createCostQueries } from "./costs.js";

const range = { from: "2026-12-01", to: "2026-12-02" };

describe("createCostQueries", () => {
  it("separates warehouses, cloud services, serverless and storage", async () => {
    const queries = createCostQueries(async (sql) => {
      if (sql.includes("METERING_DAILY_HISTORY"))
        return [
          { day: "2026-12-01", service: "WAREHOUSE_METERING", credits: 11 },
          { day: "2026-12-01", service: "PIPE", credits: 0.5 },
        ];
      if (sql.includes("DATABASE_STORAGE"))
        return [{ day: "2026-12-01", resource: "RAW", bytes: 1024 ** 4 * 2 }];
      return [{ day: "2026-12-01", resource: "ETL", credits: 10 }];
    });
    const usage = costUsageSchema.parse(await queries.costUsage(range));
    expect(usage.status).toBe("ok");
    if (usage.status !== "ok") return;
    expect(
      usage.records.map((r) => [r.resource, r.category, r.unit, r.quantity]),
    ).toEqual([
      ["ETL", "compute", "credit", 10],
      ["Cloud services", "compute", "credit", 1],
      ["Pipe", "compute", "credit", 0.5],
      ["RAW", "storage", "tb-day", 2],
    ]);
  });

  it("asks for the grant instead of failing", async () => {
    const queries = createCostQueries(async () => {
      throw Object.assign(new Error("not authorized"), { code: "002003" });
    });
    expect((await queries.costUsage(range)).status).toBe("not-configured");
  });

  it("reports other failures as failures", async () => {
    const queries = createCostQueries(async () => {
      throw new Error("network down");
    });
    await expect(queries.costUsage(range)).rejects.toThrow("network down");
  });

  it("names a query's share of its warehouse", async () => {
    const queries = createCostQueries(async () => [
      { id: "h1", resource: "ETL", name: "SELECT 1", runs: 3, share: 0.25 },
    ]);
    const workloads = costWorkloadsSchema.parse(
      await queries.costWorkloads({ range, limit: 5 }),
    );
    expect(workloads[0]).toMatchObject({ share: 0.25, resource: "ETL" });
  });

  it("suggests a shorter auto-suspend only where idle credits are real", async () => {
    const queries = createCostQueries(async () => [
      { name: "BI", used: 100, queries: 60 },
      { name: "ETL", used: 100, queries: 99.9 },
    ]);
    const findings = costFindingsSchema.parse(
      await queries.costFindings([
        { name: "BI", size: "Small", autoSuspend: 600 },
        { name: "ETL", size: "Small", autoSuspend: 600 },
        { name: "FAST", size: "Small", autoSuspend: 60 },
      ]),
    );
    expect(findings.map((f) => f.id)).toEqual(["auto-suspend:BI"]);
    expect(findings[0]?.saving).toEqual({ unit: "credit", quantity: 36 });
  });
});
