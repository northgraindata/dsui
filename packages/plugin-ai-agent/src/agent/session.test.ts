import { describe, expect, it } from "bun:test";
import { type SessionOutcome, sessionTools } from "./session";

function hooks() {
  const seen: {
    notes: string[];
    progress: unknown[];
    outcome?: SessionOutcome;
  } = { notes: [], progress: [] };
  return {
    seen,
    hooks: {
      notes: (text: string) => seen.notes.push(text),
      progress: (update: unknown) => seen.progress.push(update),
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
  it("keeps notes and reports the plan without ending", async () => {
    const { seen, hooks: session } = hooks();
    const tools = sessionTools(session);
    const plan = [
      { step: "Find why GSC fails", status: "completed" },
      { step: "Fix the GSC query", status: "in_progress" },
      { step: "Rerun the DAG", status: "pending" },
    ];
    expect(
      await run(tools.update_plan, {
        plan,
        update: "GSC groups search appearance with date.",
        notes: "Found it in gsc.py",
      }),
    ).toEqual({ saved: true });
    expect(seen.notes).toEqual(["Found it in gsc.py"]);
    expect(seen.progress).toEqual([
      { plan, update: "GSC groups search appearance with date." },
    ]);
    expect(session.ended()).toBe(false);
  });

  it("asks for one step in progress at a time", async () => {
    const { hooks: session } = hooks();
    const answer = await run(sessionTools(session).update_plan, {
      plan: [
        { step: "One", status: "in_progress" },
        { step: "Two", status: "in_progress" },
      ],
    });
    expect(JSON.stringify(answer)).toContain("one step in_progress");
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
