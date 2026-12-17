import { z } from "@northgraindata/dsui-plugin-sdk";
import { React } from "./react";

const string = z.string(),
  number = z.number(),
  optionalText = string.nullish();
const summary = z.object({
  taskId: string,
  title: string,
  state: z.enum([
    "queued",
    "running",
    "waiting_for_input",
    "paused",
    "succeeded",
    "failed",
    "cancelled",
  ]),
  reason: optionalText,
  nextAction: optionalText,
  conversationId: optionalText,
  planVersion: number,
  stepsDone: number,
  stepsTotal: number,
  currentStep: optionalText,
  updatedAt: string,
  pendingDecisions: number,
  fullAccessUntil: optionalText,
});
const decision = z.object({
  decisionId: string,
  kind: z.enum(["question", "action", "access"]),
  prompt: string,
  explanation: optionalText,
  planVersion: number,
  choices: z.array(z.object({ id: string, label: string })),
  status: string,
  answer: optionalText,
  expiresAt: string.datetime({ offset: true }),
  access: z
    .object({
      target: string,
      resources: string.array(),
      effects: string,
      warning: optionalText,
      durationMinutes: number,
      revocable: z.boolean(),
    })
    .nullish(),
});
export const taskDetail = summary.extend({
  goal: string,
  scope: z.object({ serviceIds: string.array(), pluginIds: string.array() }),
  budget: z.object({ maxSteps: number, maxMinutes: number, maxTokens: number }),
  used: z.object({ turns: number, minutes: number, tokens: number }),
  steps: z.array(
    z.object({
      id: string,
      title: string,
      status: string,
      summary: optionalText,
      evidence: string.array(),
    }),
  ),
  decisions: decision.array(),
  grants: z.array(
    z.object({
      grantId: string,
      kind: string,
      summary: string,
      expiresAt: string,
      revokedAt: optionalText,
      usedAt: optionalText,
    }),
  ),
  operations: z.array(
    z.object({
      id: string,
      target: string,
      status: string,
      summary: optionalText,
      at: string,
    }),
  ),
  lastSeq: number,
});
export type Task = z.infer<typeof taskDetail>;
export type Summary = z.infer<typeof summary>;
export type TaskDecision = z.infer<typeof decision>;
export const taskList = z.object({ tasks: summary.array() });
export const events = z.object({
  events: z.array(z.object({ seq: number, at: string, message: string })),
  lastSeq: number,
});
export const finished = (task: Summary) =>
  ["succeeded", "failed", "cancelled"].includes(task.state);
export const stale = (task: Summary) =>
  ["running", "queued"].includes(task.state) &&
  Date.now() - Date.parse(task.updatedAt) > 120000;
export class MissingProvider extends Error {}
export async function procedure<T>(
  id: string,
  input: unknown,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
) {
  const response = await fetch(
    `/api/v1/plugins/ai-employees-pro/procedures/task-${id}`,
    {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
      signal,
    },
  );
  if (response.status === 404 && id === "list")
    throw new MissingProvider("Tasks are unavailable in this workspace.");
  const result = await response.json();
  if (!response.ok)
    throw new Error(
      typeof result?.message === "string"
        ? result.message
        : "Task request failed.",
    );
  const parsed = schema.safeParse(result?.data);
  if (!parsed.success)
    throw new Error("The task response was incomplete. Refresh to try again.");
  return parsed.data;
}

// Keep the last successful read visible during a network failure. A new read
// supersedes the old one, including an in-flight poll after a decision.
export function useTaskRead<T>(
  read: (signal: AbortSignal) => Promise<T>,
  poll: (data: T) => boolean,
) {
  const [data, setData] = React.useState<T>();
  const [error, setError] = React.useState<Error>();
  const [revision, refresh] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => {
    void revision;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    async function load() {
      try {
        const result = await read(signal);
        if (signal.aborted) return;
        setData(result);
        setError(undefined);
        if (!poll(result)) return;
      } catch (e) {
        if (signal.aborted) return;
        setError(e instanceof Error ? e : new Error("Could not load tasks."));
        if (e instanceof MissingProvider) return;
      }
      timer = window.setTimeout(load, 3000);
    }
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [read, poll, revision]);
  return { data, error, refresh };
}
