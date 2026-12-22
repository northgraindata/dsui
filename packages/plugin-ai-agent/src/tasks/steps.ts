import {
  type PluginContext,
  PluginRequestError,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import type { Config, Conversation } from "../agent/model";
import { modelSecrets, selectModel } from "../agent/model-config";
import type { SessionHooks, SessionOutcome } from "../agent/session";
import { STEP_OWNER, type TurnRunner } from "../agent/turn";
import { owner, readSession } from "../storage/database";
import { type ToolGate, taskGate } from "./gate";
import { redactText } from "./redact";
import { currentTurn } from "./turn-context";

export const stepSchema = z.object({
  taskId: z.string().min(1).max(200),
  /** Proves to the gate that a call belongs to this step. The model never sees it. */
  token: z.string().min(1).max(500),
  prompt: z.string().trim().min(1).max(32_000),
  serviceIds: z.array(z.string().min(1)).max(100).default([]),
  timeoutSeconds: z.number().int().min(10).max(1_200).default(600),
  maxToolCalls: z.number().int().min(1).max(100).default(30),
  /**
   * The signed-in owner of the task, or the person who granted it access. Used
   * only after the gate confirms it.
   */
  principalId: z.string().min(1).max(200).optional(),
  /** The task owner's role; the step never runs above it. */
  maxRole: z.enum(["viewer", "operator", "admin"]).optional(),
});
export type Step = z.output<typeof stepSchema>;

/** A long task: one conversation that goes on across calls, with room to work. */
export const sessionSchema = stepSchema.extend({
  timeoutSeconds: z.number().int().min(60).max(3_600).default(1_800),
  maxToolCalls: z.number().int().min(1).max(500).default(300),
  /** The run stops once it has cost this much, in dollars. */
  maxCostUsd: z.number().positive().max(100).optional(),
});
export type Session = z.output<typeof sessionSchema>;

const ROLES = ["viewer", "operator", "admin"] as const;

export type StepResult = {
  status: "completed" | "error" | "stopped";
  text: string;
  error?: string;
  usage?: { tokens: number; costUsd?: number };
  /** How a long task ended this run, when it did. */
  session?: SessionOutcome;
  /** What a long task wrote down for itself. */
  notes?: string;
};

/** One headless turn of a task, in a conversation of its own, run to its end. */
export async function runStep(
  host: PluginContext<Config>,
  turns: TurnRunner,
  step: Step & { maxCostUsd?: number },
  long = false,
): Promise<StepResult> {
  if (currentTurn())
    throw new PluginRequestError(
      "A step cannot be started from inside an answer",
      403,
    );
  const runAs = host.access.runAs;
  if (!runAs)
    throw new PluginRequestError("This DSUI version cannot run tasks", 409);
  const { role } = host.config.tasks;
  const limit = step.maxRole ?? role;
  const effective = ROLES.indexOf(limit) < ROLES.indexOf(role) ? limit : role;
  return runAs(effective, async () => {
    const context: PluginContext<Config> = {
      ...host,
      config: {
        ...host.config,
        timeoutSeconds: step.timeoutSeconds,
        maxToolCalls: step.maxToolCalls,
      },
    };
    const model = selectModel(context.config);
    let stopped = false;
    const inner = taskGate(context, step);
    // A step that names a person runs only once that is confirmed.
    let principalId: string | undefined;
    if (step.principalId) {
      const identity = await inner.identify();
      if (!identity.principalId)
        return { status: "error", text: "", error: identity.refusal };
      principalId = identity.principalId;
    }
    // Nothing may be awaited between taking a place and starting.
    if (!turns.admitStep()) return { status: "error", text: "", error: "busy" };
    const gate: ToolGate = {
      before: async (call) => {
        const verdict = await inner.before(call);
        if (verdict.decision === "deny" && verdict.stop) stopped = true;
        return verdict;
      },
      after: inner.after,
      identify: inner.identify,
    };
    const id = long ? `session:${step.taskId}` : crypto.randomUUID();
    const stored = long ? readSession(context, id, step.taskId) : undefined;
    const conversation: Conversation = stored
      ? turns.load(context, id, stored)
      : {
          id,
          ownerId: owner(context),
          title: long ? "Task" : "Task step",
          step: { taskId: step.taskId },
          serviceIds: [],
          accessedServiceIds: [],
          accessedPluginIds: [],
          status: "idle",
          messages: [],
          tools: [],
        };
    let outcome: SessionOutcome | undefined;
    // In order, and never holding up the run: a task plugin without this
    // action, or a chat that is down, only loses the live card.
    let reported: Promise<unknown> = Promise.resolve();
    const session: SessionHooks | undefined = long
      ? {
          maxCostUsd: step.maxCostUsd,
          notes: (text) => {
            conversation.notes = text;
          },
          progress: (update) => {
            reported = reported
              .then(() =>
                context.plugins.executeAction(
                  context.config.tasks.plugin,
                  "task-progress",
                  { taskId: step.taskId, token: step.token, ...update },
                ),
              )
              .catch(() => undefined);
          },
          end: (ended) => {
            outcome ??= ended;
          },
          ended: () => outcome !== undefined,
        }
      : undefined;
    // After a break the model starts from what it wrote down, not from nothing.
    const message =
      stored && conversation.notes
        ? `${step.prompt}\n\nYour notes from before this break:\n${conversation.notes}`
        : step.prompt;
    let tokens: number | undefined;
    let cost: number | undefined;
    const settled = await new Promise<Conversation>((resolve) => {
      turns.start(
        context,
        {
          conversation,
          isNew: false,
          ownerId: `${STEP_OWNER}${conversation.id}`,
          model,
          message,
          uploads: [],
          focusServiceIds: step.serviceIds,
          gate,
          principalId,
          session,
        },
        {
          onUsage: (used) => {
            tokens = used;
          },
          onCost: (usd) => {
            cost = usd;
          },
          onSettled: resolve,
        },
      );
    });
    const text = settled.messages.at(-1)?.text ?? "";
    const usage =
      tokens === undefined
        ? {}
        : {
            usage: {
              tokens,
              ...(cost === undefined ? {} : { costUsd: cost }),
            },
          };
    // The last plan reaches the task before the run's result does.
    await reported;
    const ended = {
      ...(outcome ? { session: outcome } : {}),
      ...(conversation.notes ? { notes: conversation.notes } : {}),
    };
    const interrupted = settled.error === "Response stopped or timed out.";
    if (stopped || interrupted)
      return {
        status: "stopped",
        text,
        error: settled.error,
        ...usage,
        ...ended,
      };
    if (settled.status === "error")
      return {
        status: "error",
        text,
        error: redactText(settled.error ?? "", modelSecrets(context.config)),
        ...usage,
        ...ended,
      };
    return { status: "completed", text, ...usage, ...ended };
  });
}
