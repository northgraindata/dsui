import { describe, expect, test } from "bun:test";
import { debugFooter, toolSummary } from "./debug";

const tool = (name: string, status = "completed") =>
  ({ id: name + status, name, status, input: {} }) as never;

describe("the debug footer", () => {
  test("counts calls, in order of first use, and marks failures", () => {
    expect(
      toolSummary([
        tool("list_services"),
        tool("get_service_health"),
        tool("get_service_health", "error"),
        tool("list_services"),
      ]),
    ).toBe("list_services x2, get_service_health x2 (1 failed)");
    expect(toolSummary([])).toBe("no tools");
  });

  test("is small text on Discord and italics on Slack", () => {
    const base = { version: "0.9.2", model: "claude-haiku-5.5", tools: [] };
    expect(debugFooter({ ...base, provider: "discord" })).toBe(
      "-# debug: DSUI 0.9.2 · claude-haiku-5.5 · no tools",
    );
    expect(debugFooter({ ...base, provider: "slack" })).toBe(
      "_debug: DSUI 0.9.2 · claude-haiku-5.5 · no tools_",
    );
  });
});
