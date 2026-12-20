import { describe, expect, test } from "bun:test";
import { discordText, slackText } from "./format";

describe("italics and bold in chat", () => {
  test("Slack gets underscores for italics and keeps bold as single asterisks", () => {
    expect(slackText("*Sprawdzę zdrowie.*")).toBe("_Sprawdzę zdrowie._");
    expect(slackText("**Ważne** i *tło*")).toBe("*Ważne* i _tło_");
  });

  test("Slack leaves bullets, math and code alone", () => {
    expect(slackText("* a\n* b")).toBe("* a\n* b");
    expect(slackText("`*x*` and 2 * 3 * 4")).toBe("`*x*` and 2 * 3 * 4");
  });

  test("Discord keeps Markdown italics as written", () => {
    expect(discordText("*Sprawdzę.*\n\nGotowe.")).toBe(
      "*Sprawdzę.*\n\nGotowe.",
    );
  });
});
