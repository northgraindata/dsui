import { type PluginContext, z } from "@northgraindata/dsui-plugin-sdk";
import { failureMessage } from "../agent/errors";
import type { Config } from "../agent/model";
import { boundOutput } from "../agent/tools";

const decision = z.discriminatedUnion("decision", [
  z.object({ decision: z.literal("allow") }),
  z.object({
    decision: z.literal("deny"),
    message: z.string(),
    stop: z.boolean().optional(),
  }),
  z.object({ decision: z.literal("reuse"), output: z.unknown() }),
]);
export type GateDecision = z.output<typeof decision>;

export type GateCall = {
  callId: string;
  tool: string;
  input: unknown;
  /** For an action, whether it declares that it is safe. */
  safe?: boolean;
};

export type Identity = { principalId?: string; refusal?: string };

/** The task provider's say on every tool call of one step. */
export type ToolGate = {
  before(call: GateCall): Promise<GateDecision>;
  after(
    call: Pick<GateCall, "callId" | "tool">,
    ok: boolean,
    output: unknown,
  ): Promise<void>;
  /**
   * Whether the step acts for the person the provider named, asked again for
   * every plugin call so that a withdrawn grant counts at once.
   */
  identify(): Promise<Identity>;
};

export function taskGate(
  context: PluginContext<Config>,
  {
    taskId,
    token,
    principalId,
  }: { taskId: string; token: string; principalId?: string },
): ToolGate {
  const ask = (input: object) =>
    context.plugins.executeAction(context.config.tasks.plugin, "task-gate", {
      taskId,
      token,
      ...input,
    });
  return {
    async identify() {
      const refusal = "This step cannot show who it acts for.";
      // A bot is never a person, whatever the provider says.
      if (!principalId || principalId.startsWith("plugin:")) return { refusal };
      try {
        const verdict = decision.parse(
          await ask({
            phase: "before",
            callId: `principal:${crypto.randomUUID()}`,
            tool: "verify-principal",
            input: { principalId },
          }),
        );
        if (verdict.decision === "allow") return { principalId };
        return {
          refusal: verdict.decision === "deny" ? verdict.message : refusal,
        };
      } catch (error) {
        context.logger.warn("Could not verify who a task step acts for", {
          error: failureMessage(error),
        });
        return { refusal };
      }
    },
    // Anything but a clear answer throws, and the tool does not run.
    before: async (call) =>
      decision.parse(await ask({ phase: "before", ...call })),
    after: async ({ callId, tool }, ok, output) => {
      await ask({
        phase: "after",
        callId,
        tool,
        ok,
        output: boundOutput(output, 8_000, [token]),
      });
    },
  };
}
