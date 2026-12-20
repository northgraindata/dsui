import { describe, expect, test } from "bun:test";
import { italicNarration, withNarration } from "./narration";

describe("narration", () => {
  test("sets what came before a tool in italics, line by line", () => {
    expect(italicNarration("Sprawdzę zdrowie.\nPotem logi.")).toBe(
      "*Sprawdzę zdrowie.*\n*Potem logi.*",
    );
  });

  test("leaves code, lists, tables and already marked text alone", () => {
    const text = "```\nrun\n```\n- a\n1. b\n| t |\n*done*\nwith *part* marked";
    expect(italicNarration(text)).toBe(text);
  });

  test("only earlier steps are narration; the current step is the answer", () => {
    const blocks = new Map([
      ["1:a", "Zaraz sprawdzę."],
      ["2:b", "Gotowe: wszystko działa."],
    ]);
    expect(withNarration(blocks, 2)).toBe(
      "*Zaraz sprawdzę.*\n\nGotowe: wszystko działa.",
    );
    expect(withNarration(blocks, 1)).toBe(
      "Zaraz sprawdzę.\n\nGotowe: wszystko działa.",
    );
  });

  test("skips empty blocks", () => {
    expect(
      withNarration(
        new Map([
          ["1:a", "  "],
          ["2:b", "Ok"],
        ]),
        2,
      ),
    ).toBe("Ok");
  });
});
