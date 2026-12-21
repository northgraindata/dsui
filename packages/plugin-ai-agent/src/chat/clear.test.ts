import { describe, expect, test } from "bun:test";
import { afterClear, CLEAR_MARKER, isClearCommand } from "./clear";

describe("clearing the context", () => {
  test("only the bare word counts, in either language, with or without a slash", () => {
    for (const text of [
      "clear",
      "/clear",
      " Clear. ",
      "reset",
      "zapomnij",
      "wyczyść",
      "wyczysc!",
    ])
      expect(isClearCommand(text)).toBe(true);
    for (const text of [
      "clear the logs",
      "please clear",
      "do czego masz dostep?",
      "",
    ])
      expect(isClearCommand(text)).toBe(false);
  });

  test("drops everything up to the last time the bot said it was cleared", () => {
    const earlier = [
      { author: "style", text: "old question" },
      { author: "you", text: "old answer" },
      { author: "you", text: CLEAR_MARKER },
      { author: "style", text: "new question" },
      { author: "you", text: CLEAR_MARKER },
      { author: "style", text: "newest" },
    ];
    expect(afterClear(earlier)).toEqual([{ author: "style", text: "newest" }]);
  });

  test("keeps everything when it was never cleared, and ignores a person quoting the line", () => {
    const earlier = [
      { author: "style", text: CLEAR_MARKER },
      { author: "you", text: "answer" },
    ];
    expect(afterClear(earlier)).toEqual(earlier);
    expect(afterClear([])).toEqual([]);
  });
});
