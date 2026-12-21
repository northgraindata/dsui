import { describe, expect, test } from "bun:test";
import { defineAdapter } from "../adapter/index";
import { InvalidDefinitionError } from "../shared/errors";
import {
  type CostsCapability,
  costFindingSchema,
  costRangeSchema,
  costRecordSchema,
  costUsageSchema,
  defineCosts,
} from "./index";

const health = async () => ({
  status: "healthy" as const,
  score: 100,
  checks: [],
});

const capability: CostsCapability<unknown> = {
  usage: () => ({ status: "ok", units: [], records: [] }),
};

const adapter = (costs?: CostsCapability<unknown>) =>
  defineAdapter({
    metadata: { id: "demo", name: "Demo", version: "1.0.0" },
    context: () => ({}),
    health,
    ...(costs ? { costs } : {}),
  });

describe("costs capability", () => {
  test("is absent unless the adapter declares it", () => {
    expect(adapter().costs).toBeUndefined();
    expect(adapter(capability).costs).toBeDefined();
  });

  test("requires usage", () => {
    expect(() => defineCosts({} as CostsCapability)).toThrow(
      InvalidDefinitionError,
    );
    expect(() => defineCosts({ ...capability, findings: 1 } as never)).toThrow(
      InvalidDefinitionError,
    );
  });

  test("bounds a range and keeps it running forwards", () => {
    const ok = (from: string, to: string) =>
      costRangeSchema.safeParse({ from, to }).success;
    expect(ok("2026-01-01", "2026-01-01")).toBe(true);
    expect(ok("2026-01-02", "2026-01-01")).toBe(false);
    expect(ok("2025-01-01", "2026-06-01")).toBe(false);
  });

  test("takes a billed amount or a quantity of a unit, never neither", () => {
    const base = { day: "2026-12-01", resource: "wh", category: "compute" };
    expect(costRecordSchema.safeParse({ ...base, amount: 3 }).success).toBe(
      true,
    );
    expect(
      costRecordSchema.safeParse({ ...base, unit: "credit", quantity: 1 })
        .success,
    ).toBe(true);
    expect(costRecordSchema.safeParse({ ...base, quantity: 1 }).success).toBe(
      false,
    );
  });

  test("a missing setting is an answer, not an error", () => {
    expect(
      costUsageSchema.safeParse({
        status: "not-configured",
        missing: ["Cloud API key"],
        hint: "Add it to the connection.",
      }).success,
    ).toBe(true);
  });

  test("a finding saves units or money", () => {
    const finding = {
      id: "a",
      title: "t",
      resource: "r",
      evidence: [],
      effort: "config",
    };
    expect(
      costFindingSchema.safeParse({
        ...finding,
        saving: { unit: "credit", quantity: 10 },
      }).success,
    ).toBe(true);
    expect(costFindingSchema.safeParse(finding).success).toBe(false);
  });
});
