import { describe, expect, it } from "bun:test";
import { type SessionOutcome, sessionTools } from "./session";

function hooks() {
  const seen: { notes: string[]; outcome?: SessionOutcome } = { notes: [] };
  return {
    seen,
    hooks: {
      notes: (text: string) => seen.notes.push(text),
      end: (outcome: SessionOutcome) => {
        seen.outcome ??= outcome;
      },
      ended: () => seen.outcome !== undefined,
    },
  };
}
const run = (tool: unknown, input: unknown) =>
  (tool as { execute: (input: unknown) => unknown }).execute(input);

describe("the tools a long task ends with", () => {
  it("keeps notes without ending", async () => {
    const { seen, hooks: session } = hooks();
    const tools = sessionTools(session);
    expect(
      await run(tools.update_plan, { notes: "Found it in gsc.py" }),
    ).toEqual({ saved: true });
    expect(seen.notes).toEqual(["Found it in gsc.py"]);
    expect(session.ended()).toBe(false);
  });

  it("does not accept 'done' without evidence", async () => {
    const { hooks: session } = hooks();
    const tools = sessionTools(session);
    const refused = await run(tools.finish, {
      status: "done",
      summary: "Fixed",
      evidence: [],
    });
    expect(JSON.stringify(refused)).toContain("evidence");
    expect(session.ended()).toBe(false);
    await run(tools.finish, {
      status: "done",
      summary: "Fixed",
      evidence: ["dbt build: 12 passed"],
    });
    expect(session.ended()).toBe(true);
  });

  it("accepts 'blocked' with a reason alone, and ends on a question", async () => {
    const blocked = hooks();
    await run(sessionTools(blocked.hooks).finish, {
      status: "blocked",
      summary: "No access to the warehouse",
    });
    expect(blocked.seen.outcome).toMatchObject({
      kind: "finish",
      status: "blocked",
    });

    const asked = hooks();
    await run(sessionTools(asked.hooks).ask_person, {
      prompt: "Drop the old table?",
      choices: [
        { id: "yes", label: "Yes" },
        { id: "no", label: "No" },
      ],
    });
    expect(asked.seen.outcome).toMatchObject({
      kind: "question",
      prompt: "Drop the old table?",
    });
  });
});
