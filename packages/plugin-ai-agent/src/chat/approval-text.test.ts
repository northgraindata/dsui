import { describe, expect, it } from "bun:test";
import type { Conversation } from "../agent/model";
import { approvalText, approvalTitle } from "./approval-text";

type Tool = Conversation["tools"][number];

const change = (path: string, diff: string) => ({
  path,
  status: "modified" as const,
  added: 1,
  removed: 1,
  diff,
});
const pullRequest = (changes: ReturnType<typeof change>[]): Tool => ({
  id: "t1",
  name: "execute_plugin_action",
  input: { pluginId: "code-repository", actionId: "open-draft-change" },
  status: "waiting",
  approval: {
    safe: false,
    summary: "Sums refunds per order so the unique test passes again.",
    preview: {
      title: "Open a draft pull request",
      target: "northgrain/analytics",
      details: [
        { label: "Title", value: "Deduplicate refunds" },
        { label: "Into", value: "main" },
      ],
      changes,
    },
  },
});

describe("approval text", () => {
  it("says what the action does, why, and what it changes", () => {
    const tool = pullRequest([
      change("models/fct_revenue.sql", "@@ -1,1 +1,1 @@\n-a\n+b"),
    ]);
    expect(approvalTitle(tool, "Code repositories")).toBe(
      "Open a draft pull request in northgrain/analytics",
    );
    expect(approvalText(tool, "Code repositories", 2_700)).toEqual({
      approvable: true,
      text: [
        "**Open a draft pull request in northgrain/analytics**?",
        "Sums refunds per order so the unique test passes again.",
        "Title: Deduplicate refunds",
        "Into: main",
        "`models/fct_revenue.sql` +1 −1\n```\n@@ -1,1 +1,1 @@\n-a\n+b\n```",
      ].join("\n"),
    });
  });

  it("keeps a large change approvable by listing its files without the diff", () => {
    const tool = pullRequest([change("models/big.sql", "+x\n".repeat(2_000))]);
    const { text, approvable } = approvalText(tool, undefined, 2_700);
    expect(approvable).toBe(true);
    expect(text).toContain("`models/big.sql` +1 −1");
    expect(text).not.toContain("```");
  });

  it("only lets an action be declined when its input cannot be shown", () => {
    const tool: Tool = {
      id: "t2",
      name: "execute_action",
      input: {
        serviceId: "db",
        actionId: "run-query",
        input: { sql: "x".repeat(3_000) },
      },
      status: "waiting",
      approval: { safe: false, summary: "Runs a query." },
    };
    const { text, approvable } = approvalText(tool, "Warehouse", 2_700);
    expect(approvable).toBe(false);
    expect(text).toStartWith("**Run query in Warehouse**?\nRuns a query.");
  });
});
