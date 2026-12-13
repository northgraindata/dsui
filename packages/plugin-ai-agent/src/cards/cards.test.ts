import { describe, expect, test } from "bun:test";
import { exampleCards } from "./examples";
import { change, layers, renderCard } from "./render";
import { cardSchema } from "./schema";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("cards", () => {
  for (const [name, input] of Object.entries(exampleCards))
    test(`draws ${name} as a PNG twice the card's width`, async () => {
      const png = await renderCard(cardSchema.parse(input), {
        now: new Date("2026-12-14T09:52:00Z"),
      });
      expect(png.subarray(0, 4)).toEqual(PNG);
      expect(png.readUInt32BE(16)).toBe(2400);
      if (process.env.CARDS_OUT)
        await Bun.write(`${process.env.CARDS_OUT}/${name}.png`, png);
    });

  test("refuses a series that does not match its labels", () => {
    const result = cardSchema.safeParse({
      ...exampleCards["chart-bars"],
      labels: ["Germany"],
    });
    expect(result.success).toBe(false);
  });

  test("refuses more bars than fit", () => {
    const labels = Array.from({ length: 13 }, (_, index) => `L${index}`);
    const result = cardSchema.safeParse({
      ...exampleCards["chart-bars"],
      labels,
      series: [{ name: "Now", values: labels.map(() => 1) }],
    });
    expect(result.success).toBe(false);
  });

  test("refuses an edge to a node that is not there", () => {
    const result = cardSchema.safeParse({
      ...exampleCards["lineage-broken"],
      edges: [["raw", "missing"]],
    });
    expect(result.success).toBe(false);
  });

  test("puts each node one column after what feeds it", () => {
    const columns = layers({
      nodes: ["a", "b", "c", "d"].map((id) => ({ id, label: id })),
      edges: [
        ["a", "b"],
        ["b", "c"],
        ["a", "c"],
        ["d", "c"],
      ],
    });
    expect(columns.map((column) => column.map(({ id }) => id))).toEqual([
      ["a", "d"],
      ["b"],
      ["c"],
    ]);
  });

  test("survives a cycle", () => {
    const columns = layers({
      nodes: ["a", "b"].map((id) => ({ id, label: id })),
      edges: [
        ["a", "b"],
        ["b", "a"],
      ],
    });
    expect(columns.flat()).toHaveLength(2);
  });

  test("says nothing about a change from zero", () => {
    expect(change(10, 0)).toBeUndefined();
    expect(change(110, 100)).toBeCloseTo(10);
  });
});
