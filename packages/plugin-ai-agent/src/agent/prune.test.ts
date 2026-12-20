import { describe, expect, it } from "bun:test";
import type { ModelMessage } from "ai";
import { pruneOldResults } from "./prune";

const call = (id: string, size: number): ModelMessage => ({
  role: "tool",
  content: [
    {
      type: "tool-result",
      toolCallId: id,
      toolName: "read",
      output: { type: "text", value: "x".repeat(size) },
    },
  ],
});
const text = (message?: ModelMessage) => JSON.stringify(message?.content);

describe("pruning old results", () => {
  it("does nothing while the history is small, so the cache stays warm", () => {
    const messages = Array.from({ length: 30 }, (_, i) => call(`c${i}`, 2_000));
    expect(pruneOldResults(messages)).toBe(messages);
  });

  it("leaves out old long results, keeps the newest whole, and says how to get them back", () => {
    const messages = Array.from({ length: 40 }, (_, i) => call(`c${i}`, 9_000));
    const pruned = pruneOldResults(messages);
    expect(text(pruned[0])).toContain("left out to save space");
    expect(text(pruned[0])).toContain("Call the tool again");
    expect(text(pruned[29])).toContain("left out");
    expect(text(pruned[30])).not.toContain("left out");
    expect(pruned[39]).toBe(messages[39]);
    expect(pruned).toHaveLength(40);
  });

  it("keeps short results even when they are old", () => {
    const messages = [
      ...Array.from({ length: 30 }, (_, i) => call(`l${i}`, 9_000)),
      ...Array.from({ length: 12 }, (_, i) => call(`s${i}`, 20)),
    ];
    const pruned = pruneOldResults(messages);
    expect(pruned[31]).toEqual(messages[31]);
  });
});
