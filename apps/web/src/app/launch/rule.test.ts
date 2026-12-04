import { describe, expect, test } from "bun:test";
import { shouldPlay } from "./rule";

const home = { path: "/", base: "/", reducedMotion: false };

describe("launch animation", () => {
  test("plays on every load of the home page", () => {
    expect(shouldPlay(home)).toBe(true);
    expect(shouldPlay({ ...home, path: "/demo", base: "/demo/" })).toBe(true);
  });

  test("never delays a link into the application", () => {
    expect(shouldPlay({ ...home, path: "/services/dbt/runs/1" })).toBe(false);
    expect(shouldPlay({ ...home, path: "/settings" })).toBe(false);
  });

  test("respects reduced motion", () => {
    expect(shouldPlay({ ...home, reducedMotion: true })).toBe(false);
  });
});
