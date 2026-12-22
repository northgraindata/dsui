import { z } from "@northgraindata/dsui-plugin-sdk";
import { tool } from "ai";

export const planStepSchema = z.object({
  step: z.string().trim().min(1).max(160),
  status: z.enum(["pending", "in_progress", "completed", "failed"]),
});
export type PlanStep = z.output<typeof planStepSchema>;

export const planInput = z.object({
  /** The whole plan each time, in order. The team sees it as the task's card. */
  plan: z.array(planStepSchema).min(1).max(12),
  /** A few sentences for the team, in their language. Posted to the chat. */
  update: z.string().trim().max(1_500).optional(),
  /** For yourself: what you found, exactly, to go on from after a break. */
  notes: z.string().trim().max(6_000).optional(),
});
export type PlanUpdate = z.output<typeof planInput>;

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
  /** The plan and the update the team reads, each time the model changes them. */
  progress?(update: Omit<PlanUpdate, "notes">): void;
  end(outcome: SessionOutcome): void;
  ended(): boolean;
};

export const sessionToolDescriptions = {
  update_plan: `Keep the task's plan, which the team watches in the chat as a checklist.
- Send the whole plan every time, 3 to 8 short steps in the team's language, each one a result ("GSC ingest loads again"), not a tool call.
- Exactly one step is in_progress while you work. Mark a step completed as soon as it is done and checked, not in a batch at the end; failed when you gave up on it. Add, drop or rewrite steps when you learn more.
- update: one to three plain sentences for the team about what you just found or did and what comes next. Markdown is fine. Leave it out when nothing new happened.
- notes: for you alone, what you found exactly (names, run IDs, error messages, file paths). You start from these if the run is interrupted.`,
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
      execute: ({ plan, update, notes }) => {
        if (notes) session.notes(notes);
        session.progress?.({ plan, ...(update ? { update } : {}) });
        const doing = plan.filter((item) => item.status === "in_progress");
        return doing.length > 1
          ? {
              saved: true,
              note: "Keep one step in_progress at a time.",
            }
          : { saved: true };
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
