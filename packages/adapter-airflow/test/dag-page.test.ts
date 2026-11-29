import { describe, expect, test } from "bun:test";
import type { AirflowClient, Asset, DagDetails } from "../src/context";
import { createContext } from "../src/context";
import { dagAssets, dagFacts } from "../src/resources/dag-page";

const dag = {
  isPaused: false,
  schedule: "0 5 * * *",
  nextRun: "2026-11-29T05:00:00Z",
  ownerList: ["analytics"],
  tagList: ["finance"],
} as unknown as DagDetails;

describe("a DAG's facts", () => {
  test("leave its times for the reader's settings", () => {
    const [state, next, owner, tag] = dagFacts(dag, {
      state: "failed",
    } as never);
    expect(state).toEqual({
      kind: "state",
      label: "Last run failed",
      tone: "unavailable",
    });
    expect(next).toEqual({
      kind: "text",
      icon: "clock",
      label: "0 5 * * * · next",
      at: "2026-11-29T05:00:00Z",
    });
    expect([owner?.label, tag?.label]).toEqual(["analytics", "finance"]);
  });

  test("say that a paused DAG has no next run", () => {
    const [state, next] = dagFacts({ ...dag, isPaused: true }, undefined);
    expect(state?.label).toBe("Paused");
    expect(next?.label).toBe("0 5 * * * · next paused");
    expect(next?.at).toBeUndefined();
  });
});

const asset = (id: number, consuming: string, producing: string) =>
  ({
    assetId: id,
    name: `asset_${id}`,
    consumerDags: consuming.split(", "),
    producerDags: [producing.split(".")[0]],
  }) as Asset;

function contextWith(client: Partial<AirflowClient>) {
  return createContext(client as AirflowClient, {} as never);
}

test("sorts a DAG's assets into what it waits for and what it writes", async () => {
  const ctx = contextWith({
    listDagAssets: async () => [
      asset(1, "daily, other", "ingest.load"),
      asset(2, "other", "daily.publish"),
      // Another DAG whose name only starts the same.
      asset(3, "daily_eu", "daily_eu.publish"),
    ],
    listAssetEventPage: async (assetId) => ({
      total: 0,
      items:
        assetId === 1 ? [{ timestamp: "2026-11-28T13:44:00Z" } as never] : [],
    }),
  });
  const links = await dagAssets.definition.query(
    dagAssets({ dagId: "daily" }).input as never,
    ctx,
  );
  expect(links).toMatchObject({
    groups: [
      {
        label: "Waits for",
        items: [
          {
            name: "asset_1",
            detail: "last event",
            at: "2026-11-28T13:44:00Z",
            path: "/assets/1",
          },
        ],
      },
      {
        label: "Writes",
        items: [{ name: "asset_2", detail: "no events yet" }],
      },
    ],
  });
});
