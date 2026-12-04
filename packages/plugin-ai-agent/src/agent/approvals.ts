import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { PluginRequestError } from "@northgraindata/dsui-plugin-sdk";
import type { Config } from "./model";
import { toolInputSchemas } from "./tools";

/**
 * `ask`: every action waits. `safe`: only actions not declared safe wait.
 * `all`: nothing waits.
 */
export const approvalModes = ["ask", "safe", "all"] as const;
export type ApprovalMode = (typeof approvalModes)[number];
export type Decision = "once" | "always" | "decline";
export type Answer = Decision | "expired" | "stopped";

export type ActionTarget = {
  /** Identifies one action on one service or plugin, for remembered answers. */
  key: string;
  /** False unless the action declares that it is safe. */
  safe: boolean;
};

/** Looks the requested action up before anyone is asked about it. */
export async function actionTarget(
  context: PluginContext<Config>,
  tool: "execute_action" | "execute_plugin_action",
  raw: unknown,
): Promise<ActionTarget> {
  if (tool === "execute_action") {
    const { serviceId, actionId } = toolInputSchemas.execute_action.parse(raw);
    await context.access.require(serviceId, "execute");
    const action = (await context.services.listActions(serviceId))?.find(
      (item) => item.id === actionId,
    );
    if (!action) throw new PluginRequestError("Action not found", 404);
    return {
      key: JSON.stringify(["service", serviceId, actionId]),
      safe: action.safe === true,
    };
  }
  const { pluginId, actionId } =
    toolInputSchemas.execute_plugin_action.parse(raw);
  const action = (await context.plugins.listActions(pluginId))?.find(
    (item) => item.id === actionId,
  );
  if (!action) throw new PluginRequestError("Plugin action not found", 404);
  return {
    key: JSON.stringify(["plugin", pluginId, actionId]),
    safe: action.safe === true,
  };
}

export function needsApproval(
  mode: ApprovalMode,
  target: ActionTarget,
  allowed: boolean,
) {
  if (mode === "all" || allowed) return false;
  return !(mode === "safe" && target.safe);
}

type Waiting = { conversationId: string; answer(decision: Decision): void };

/** Actions of running turns that are held until their owner answers. */
export class PendingApprovals {
  private readonly waiting = new Map<string, Waiting>();

  constructor(private readonly timeoutMs: number) {}

  wait(
    toolId: string,
    conversationId: string,
    signal: AbortSignal,
  ): Promise<Answer> {
    if (signal.aborted) return Promise.resolve("stopped");
    return new Promise((resolve) => {
      const finish = (answer: Answer) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        this.waiting.delete(toolId);
        resolve(answer);
      };
      const stop = () => finish("stopped");
      const timer = setTimeout(() => finish("expired"), this.timeoutMs);
      signal.addEventListener("abort", stop, { once: true });
      this.waiting.set(toolId, { conversationId, answer: finish });
    });
  }

  /** False when nothing waits under this id any more. */
  answer(conversationId: string, toolId: string, decision: Decision) {
    const waiting = this.waiting.get(toolId);
    if (waiting?.conversationId !== conversationId) return false;
    waiting.answer(decision);
    return true;
  }
}

/** A time budget that does not run while the turn waits for a person. */
export function pausableTimeout(ms: number, expire: () => void) {
  let remaining = ms;
  let since = Date.now();
  let holds = 0;
  let timer: ReturnType<typeof setTimeout> | undefined = setTimeout(expire, ms);
  const stop = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    pause() {
      if (holds++ > 0) return;
      remaining = Math.max(0, remaining - (Date.now() - since));
      stop();
    },
    resume() {
      if (--holds > 0) return;
      since = Date.now();
      timer = setTimeout(expire, remaining);
    },
    stop,
  };
}
