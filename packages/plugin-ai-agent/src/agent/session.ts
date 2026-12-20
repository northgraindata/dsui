import { z } from "@northgraindata/dsui-plugin-sdk";
import { tool } from "ai";

export const planInput = z.object({
  notes: z.string().trim().min(1).max(6_000),
});

export const askInput = z.object({
  prompt: z.string().trim().min(1).max(1_000),
  explanation: z.string().trim().max(1_500).optional(),
  choices: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        label: z.string().min(1).max(80),
      }),
    )
    .min(2)
    .max(4),
});

export const finishInput = z.object({
  status: z.enum(["done", "failed", "blocked"]),
  summary: z.string().trim().min(1).max(2_000),
  /** What was run or read to know it, with the result. Required for "done". */
  evidence: z.array(z.string().trim().min(1).max(500)).max(20).default([]),
  /** What could not be checked here. */
  notChecked: z.array(z.string().trim().min(1).max(300)).max(10).default([]),
});

/** How a session ended, as the task that started it needs to know. */
export type SessionOutcome =
  | ({ kind: "finish" } & z.output<typeof finishInput>)
  | ({ kind: "question" } & z.output<typeof askInput>)
  | { kind: "limit"; limit: "cost" };

/** What a long run reports through, instead of ending its answer with JSON. */
export type SessionHooks = {
  /** Stops the run when it has cost this much, in dollars. */
  maxCostUsd?: number;
  notes(text: string): void;
  end(outcome: SessionOutcome): void;
  ended(): boolean;
};

export const sessionToolDescriptions = {
  update_plan:
    "Write your notes for this task: what is done, what you found (exact names, IDs, run IDs, error messages, file paths), what you will do next. Replaces the earlier notes. Call it after each milestone, because your notes are what you start from if this run is interrupted.",
  ask_person:
    "Ask the person who owns this task one question that only they can answer, with two to four choices. Use it only when you cannot go on without the answer. The run pauses until they reply.",
  finish:
    'End the task. Use status "done" only when the work is finished and you checked it: list what you ran or read as evidence, with the result, and what you could not check. Use "failed" or "blocked" when it cannot be done, and say why.',
} as const;

export const NEEDS_EVIDENCE =
  'A task is not done until you can show how you know. Run or read something that proves it, then call finish again with that in "evidence".';

/** The tools a long task ends and records itself with. They touch nothing else. */
export function sessionTools(session: SessionHooks) {
  return {
    update_plan: tool({
      description: sessionToolDescriptions.update_plan,
      inputSchema: planInput,
      execute: ({ notes }) => {
        session.notes(notes);
        return { saved: true };
      },
    }),
    ask_person: tool({
      description: sessionToolDescriptions.ask_person,
      inputSchema: askInput,
      execute: (input) => {
        session.end({ kind: "question", ...input });
        return { asked: true };
      },
    }),
    finish: tool({
      description: sessionToolDescriptions.finish,
      inputSchema: finishInput,
      execute: (input) => {
        if (input.status === "done" && !input.evidence.length)
          return { error: NEEDS_EVIDENCE };
        session.end({ kind: "finish", ...input });
        return { finished: true };
      },
    }),
  };
}
