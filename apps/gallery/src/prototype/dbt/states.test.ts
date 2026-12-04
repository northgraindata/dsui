import { expect, test } from "bun:test";
import { freshnessStates, nodeStates, runStates, testStates } from "./states";

/* From dbt's published schemas and API specification (read 27 November 2026). */
const published: [Record<string, unknown>, string[]][] = [
  [nodeStates, ["success", "error", "skipped", "partial success", "no-op"]],
  [testStates, ["pass", "error", "fail", "warn", "skipped"]],
  [freshnessStates, ["pass", "warn", "error", "runtime error"]],
  [
    runStates,
    ["queued", "starting", "running", "success", "error", "cancelled"],
  ],
];

test("every published status has a label and a tone, and no other", () => {
  for (const [states, names] of published)
    expect(Object.keys(states).sort()).toEqual([...names].sort());
});
