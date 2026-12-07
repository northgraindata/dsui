import { describe, expect, test } from "bun:test";
import {
  elapsed,
  glyphOf,
  graphLayout,
  labelledColumns,
  tickStep,
} from "./model";

describe("run grid", () => {
  test("prints a few times, and always the selected one", () => {
    expect(labelledColumns(52, 51)).toEqual([51, 38, 25, 12]);
    expect(labelledColumns(52, 3)).toContain(3);
  });

  test("never prints two times over each other", () => {
    const shown = labelledColumns(52, 40, 43).sort((a, b) => a - b);
    for (let at = 1; at < shown.length; at += 1)
      expect((shown[at] ?? 0) - (shown[at - 1] ?? 0)).toBeGreaterThanOrEqual(7);
  });

  test("ticks fall on round times, five at most", () => {
    expect(tickStep(70)).toBe(15);
    expect(tickStep(1500)).toBe(300);
    expect(tickStep(500_000)).toBe(86_400);
  });

  test("a run still going is counted until now", () => {
    const run = {
      durationMs: null,
      startedAt: "2026-01-01T00:00:00Z",
      state: "running",
    };
    expect(elapsed(run, Date.parse("2026-01-01T00:01:00Z"))).toBe(60_000);
    expect(elapsed({ ...run, state: "queued" })).toBe(0);
  });

  test("an unknown operator gets a neutral mark", () => {
    expect(glyphOf("SQLExecuteQueryOperator")).toBe("sql");
    expect(glyphOf("DbtTestOperator")).toBe("dbt");
    expect(glyphOf("Task")).toBe("python");
    expect(glyphOf("EmailOperator")).toBe("bolt");
  });

  test("a task sits after everything it waits for, columns centered", () => {
    const task = (taskId: string, upstream: string[] = []) => ({
      taskId,
      name: taskId,
      operator: "",
      upstream,
    });
    const { places } = graphLayout([
      task("a"),
      task("b"),
      task("c", ["a", "b"]),
      task("d", ["c", "a"]),
    ]);
    expect(places.get("a")?.x).toBe(places.get("b")?.x);
    expect(places.get("c")?.x).toBeGreaterThan(places.get("a")?.x ?? 0);
    expect(places.get("d")?.x).toBeGreaterThan(places.get("c")?.x ?? 0);
    expect(places.get("c")?.y).toBe(
      ((places.get("a")?.y ?? 0) + (places.get("b")?.y ?? 0)) / 2,
    );
  });
});
