import {
  type PluginContext,
  PluginRequestError,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import type { Config, Conversation } from "../agent/model";
import { modelSecrets, selectModel } from "../agent/model-config";
import { STEP_OWNER, type TurnRunner } from "../agent/turn";
import { owner } from "../storage/database";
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

const ROLES = ["viewer", "operator", "admin"] as const;

export type StepResult = {
  status: "completed" | "error" | "stopped";
  text: string;
  error?: string;
  usage?: { tokens: number };
};

/** One headless turn of a task, in a conversation of its own, run to its end. */
export async function runStep(
  host: PluginContext<Config>,
  turns: TurnRunner,
  step: Step,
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
    const conversation: Conversation = {
      id: crypto.randomUUID(),
      ownerId: owner(context),
      title: "Task step",
      step: { taskId: step.taskId },
      serviceIds: [],
      accessedServiceIds: [],
      accessedPluginIds: [],
      status: "idle",
      messages: [],
      tools: [],
    };
    let tokens: number | undefined;
    const settled = await new Promise<Conversation>((resolve) => {
      turns.start(
        context,
        {
          conversation,
          isNew: false,
          ownerId: `${STEP_OWNER}${conversation.id}`,
          model,
          message: step.prompt,
          uploads: [],
          focusServiceIds: step.serviceIds,
          gate,
          principalId,
        },
        {
          onUsage: (used) => {
            tokens = used;
          },
          onSettled: resolve,
        },
      );
    });
    const text = settled.messages.at(-1)?.text ?? "";
    const usage = tokens === undefined ? {} : { usage: { tokens } };
    const interrupted = settled.error === "Response stopped or timed out.";
    if (stopped || interrupted)
      return { status: "stopped", text, error: settled.error, ...usage };
    if (settled.status === "error")
      return {
        status: "error",
        text,
        error: redactText(settled.error ?? "", modelSecrets(context.config)),
        ...usage,
      };
    return { status: "completed", text, ...usage };
  });
}
