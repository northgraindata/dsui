import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { snapshotSchema } from "../src/contract.js";
import { hostSnapshot } from "../src/resources/snapshot.js";
import { recordOperations } from "../src/stores/history.js";

function context(admin: boolean, storage: { openDatabase: () => Database }) {
  return {
    storage,
    config: { paths: [{ path: "/", mount: "/" }], maxVolumes: 4 },
    access: {
      requireAdmin: async () => {
        if (!admin) throw new Error("Forbidden");
      },
    },
    services: { get: async () => ({ name: "Warehouse" }) },
    diagnostics: {
      read: async () => ({
        processes: [],
        operations: [],
        droppedOperations: 0,
      }),
    },
  } as unknown as Parameters<typeof hostSnapshot.query>[1];
}

const operation = {
  id: "op-1",
  adapterId: "duckdb",
  serviceId: "warehouse",
  kind: "query",
  startedAt: Date.now(),
  durationMs: 12,
  outcome: "active" as const,
};

test("names services and marks work nobody observes as interrupted", async () => {
  const db = new Database(":memory:");
  const storage = { openDatabase: () => db };
  recordOperations(storage, [operation]);
  const snapshot = snapshotSchema.parse(
    await hostSnapshot.query({}, context(true, storage)),
  );
  expect(snapshot.volumes.map((volume) => volume.mount)).toEqual(["/"]);
  expect(snapshot.activity).toMatchObject([
    { service: "Warehouse", outcome: "interrupted" },
  ]);
});

test("shows no processes or activity to someone who is not an administrator", async () => {
  const db = new Database(":memory:");
  const storage = { openDatabase: () => db };
  recordOperations(storage, [operation]);
  const snapshot = await hostSnapshot.query({}, context(false, storage));
  expect(snapshot).toMatchObject({ processes: [], activity: [] });
});
