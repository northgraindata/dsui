import { expect, test } from "bun:test";
import type { AirflowClient, Asset } from "../src/context";
import { createContext } from "../src/context";
import {
  assetEventList,
  assetLineage,
  assetList,
} from "../src/resources/assets";

const asset = (id: number, name: string, group = "raw"): Asset => ({
  assetId: id,
  name,
  uri: `s3://bucket/${name}`,
  group,
  createdAt: "",
  updatedAt: "",
  consumerDags: id === 1 ? ["daily", "weekly"] : [],
  producerDags: id === 1 ? ["ingest"] : [],
  consumingDags: "",
  producingTasks: "",
});

function setup(client: Partial<AirflowClient>) {
  return createContext(client as AirflowClient, {} as never);
}

const query = (resource: any, input: object, ctx: unknown) =>
  resource.definition.query(resource(input).input, ctx);

const ALL = [
  asset(1, "orders", "core"),
  asset(2, "customers"),
  asset(3, "clicks"),
];

test("assets are sorted by name, and only the shown ones read their last event", async () => {
  const read: number[] = [];
  const page = await query(
    assetList,
    { limit: 2 },
    setup({
      listAssetPage: async ({ limit, offset }) => ({
        items: ALL.slice(offset, offset + limit),
        total: ALL.length,
      }),
      listAssetEventPage: async (id) => {
        read.push(id);
        return {
          total: 1,
          items: [{ timestamp: "2026-11-28T10:00:00Z" } as never],
        };
      },
    }),
  );
  expect(page.items.map((item: { name: string }) => item.name)).toEqual([
    "clicks",
    "customers",
  ]);
  expect(read.sort()).toEqual([2, 3]);
  expect(page.total).toBe(3);
  expect(page.choices).toEqual({ group: ["core", "raw"] });
});

test("an asset is found by part of its name or URI, within a group", async () => {
  const ctx = setup({
    listAssetPage: async () => ({ items: ALL, total: 3 }),
    listAssetEventPage: async () => ({ items: [], total: 0 }),
  });
  const found = await query(assetList, { search: "ORDER", group: "core" }, ctx);
  expect(found.items).toHaveLength(1);
  expect(found.items[0]).toMatchObject({
    writtenBy: "ingest",
    schedules: "2 DAGs",
    lastEventAt: "",
    lastEventNote: "No events yet",
    glyph: "bucket",
  });
});

test("lineage shows who writes an asset and which DAGs wait for it", async () => {
  const lineage = await query(
    assetLineage,
    { assetId: 1 },
    setup({
      getAsset: async () => ALL[0] as Asset,
      getDag: async (dagId) => ({ isPaused: dagId === "weekly" }) as never,
      listDagRuns: async (dagId) =>
        dagId === "ingest" ? [{ state: "failed" } as never] : [],
    }),
  );
  expect(lineage.upstream.items).toEqual([
    {
      name: "ingest",
      detail: "Latest run failed",
      tone: "unavailable",
      path: "/dags/ingest",
    },
  ]);
  expect(lineage.downstream.items.map((item: any) => item.detail)).toEqual([
    "Never run",
    "Paused",
  ]);
});

test("each event says how many runs it started", async () => {
  const page = await query(
    assetEventList,
    { assetId: 1 },
    setup({
      listAssetEventPage: async () => ({
        total: 1,
        items: [
          {
            eventId: 7,
            assetId: 1,
            timestamp: "2026-11-28T10:00:00Z",
            sourceDagId: "ingest",
            sourceTaskId: "load",
            sourceRunId: "r1",
            sourceMapIndex: null,
            triggeredRuns: 2,
          },
        ],
      }),
    }),
  );
  expect(page.items[0].triggeredRuns).toBe(2);
});
