import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import type { DraftAttachment } from "../attachments/attachments";
import { type ChatOrigin, withOrigin } from "../chat/origin";
import type { MessageReply } from "../chat/replies";
import { actionKey } from "../chat/task";
import { generatedTitle } from "../chat/title";
import { approvalMode, read, save } from "../storage/database";
import type { ToolGate } from "../tasks/gate";
import { forbiddenCall } from "../tasks/guard";
import { withTurn } from "../tasks/turn-context";
import type { AgentRuntime, ChatContext } from "./agent";
import {
  actionTarget,
  type Decision,
  needsApproval,
  PendingApprovals,
  pausableTimeout,
  shownPreview,
} from "./approvals";
import { readAttachment } from "./attachment-tool";
import { failureMessage } from "./errors";
import type { Config, Conversation } from "./model";
import { modelSecrets, type selectModel } from "./model-config";
import type { SessionHooks } from "./session";
import {
  boundOutput,
  executeTool,
  isTruncatedEvidence,
  withAbortSignal,
} from "./tools";

type Tool = Conversation["tools"][number];

export type TurnRequest = {
  conversation: Conversation;
  /** A new conversation also gets a model-generated title. */
  isNew: boolean;
  /** Whose approval mode applies and whose running turn this counts as. */
  ownerId: string;
  model: ReturnType<typeof selectModel>;
  message: string;
  replyTo?: MessageReply;
  uploads: readonly DraftAttachment[];
  focusServiceIds: string[];
  chat?: ChatContext;
  origin?: ChatOrigin;
  /** Actions that run without asking, agreed before the turn. */
  approved?: ReadonlySet<string>;
  /**
   * Set when the turn is one step of a task. Nobody is there to ask, so the
   * gate decides about every tool call.
   */
  gate?: ToolGate;
  /** The person a step acts for, already confirmed by its gate. */
  principalId?: string;
  /** Set when the turn is a long task that ends through its own tools. */
  session?: SessionHooks;
};

/** Lets a surface other than the web drawer follow a turn. */
export type TurnHooks = {
  onText?(text: string): void;
  /** An action waits for an answer through `TurnRunner.answer`. */
  onWaiting?(tool: Tool, conversation: Conversation): void;
  /** Tokens the answer used, where the provider reports them. */
  onUsage?(tokens: number): void;
  /** What the answer cost in dollars, where the provider reports it. */
  onCost?(usd: number): void;
  /** The turn ended, whether it finished, failed or was stopped. */
  onSettled?(conversation: Conversation): void;
};

const MAX_REQUESTS_PER_MINUTE_GLOBAL = 30;
const MAX_CONCURRENT_TURNS = 8;
/** Task steps leave the rest for people asking questions. */
const MAX_CONCURRENT_STEPS = 4;
export const STEP_OWNER = "step:";

/** Runs agent turns and holds what only exists while one runs. */
export class TurnRunner {
  readonly approvals: PendingApprovals;
  private readonly active = new Map<
    string,
    { controller: AbortController; done: Promise<void>; ownerId: string }
  >();
  private readonly requests = new Map<string, number[]>();
  private globalRequests: number[] = [];

  constructor(
    private readonly runtime: AgentRuntime,
    approvalTimeoutMs: number,
  ) {
    this.approvals = new PendingApprovals(approvalTimeoutMs);
  }

  isRunning(conversationId: string) {
    return this.active.has(conversationId);
  }

  /**
   * Reads a conversation, repairing one whose turn died with the process.
   * `owned` reads it without the current principal, for a chat thread.
   */
  load(context: PluginContext<Config>, id: string, owned?: Conversation) {
    const conversation = owned ?? read(context, id);
    if (conversation.status === "running" && !this.active.has(id)) {
      conversation.status = "error";
      conversation.error =
        "The previous response was interrupted. Send a new message to continue.";
      // Nothing holds these any more, so they can never run.
      for (const tool of conversation.tools)
        if (tool.status === "waiting") {
          tool.status = "declined";
          tool.output = { error: "Interrupted before it was approved." };
        }
      save(context, conversation);
    }
    return conversation;
  }

  /** Counts a request against the limits, or refuses it. */
  admit(key: string, perMinute: number) {
    const nowMs = Date.now();
    const recent = (this.requests.get(key) ?? []).filter(
      (timestamp) => nowMs - timestamp < 60_000,
    );
    this.globalRequests = this.globalRequests.filter(
      (timestamp) => nowMs - timestamp < 60_000,
    );
    if (recent.length >= perMinute)
      throw new PluginRequestError(
        "Too many agent requests. Please wait a minute and try again.",
        429,
      );
    if (this.globalRequests.length >= MAX_REQUESTS_PER_MINUTE_GLOBAL)
      throw new PluginRequestError(
        "The agent has reached its request limit. Please try again later.",
        429,
      );
    if ([...this.active.values()].some((run) => run.ownerId === key))
      throw new PluginRequestError(
        "An agent response is already running for this account",
        429,
      );
    if (this.active.size >= MAX_CONCURRENT_TURNS)
      throw new PluginRequestError(
        "The agent is busy. Please try again shortly.",
        429,
      );
    recent.push(nowMs);
    this.globalRequests.push(nowMs);
    while (this.requests.size >= 10_000) {
      const oldest = this.requests.keys().next().value;
      if (!oldest) break;
      this.requests.delete(oldest);
    }
    this.requests.set(key, recent);
  }

  /** False when a task step has to wait for a free place. */
  admitStep() {
    const steps = [...this.active.values()].filter((run) =>
      run.ownerId.startsWith(STEP_OWNER),
    );
    return (
      steps.length < MAX_CONCURRENT_STEPS &&
      this.active.size < MAX_CONCURRENT_TURNS
    );
  }

  /** False when nothing waits under this id any more. */
  answer(conversationId: string, toolId: string, decision: Decision) {
    return this.approvals.answer(conversationId, toolId, decision);
  }

  cancel(conversationId: string, reason: string) {
    this.active.get(conversationId)?.controller.abort(new Error(reason));
  }

  async stop() {
    for (const run of this.active.values()) run.controller.abort();
    await Promise.allSettled([...this.active.values()].map((run) => run.done));
  }

  /** Records the user's message and starts the answer in the background. */
  start(
    context: PluginContext<Config>,
    request: TurnRequest,
    hooks: TurnHooks = {},
  ) {
    const { conversation, model, ownerId } = request;
    if (this.active.has(conversation.id))
      throw new PluginRequestError("A response is already running", 409);
    const secrets = modelSecrets(context.config);
    conversation.accessedServiceIds = [
      ...new Set([
        ...conversation.accessedServiceIds,
        ...request.focusServiceIds,
      ]),
    ];
    conversation.serviceIds = [];
    conversation.modelKey = model.key;
    const now = new Date().toISOString();
    const userMessageId = crypto.randomUUID();
    conversation.messages.push({
      id: userMessageId,
      role: "user",
      text: request.message,
      ...(request.replyTo ? { replyTo: request.replyTo } : {}),
      attachments: request.uploads.map(({ id, name, mediaType, size }) => ({
        id,
        name,
        mediaType,
        size,
      })),
      createdAt: now,
    });
    const assistant = {
      id: crypto.randomUUID(),
      role: "assistant" as const,
      model: { provider: model.provider, id: model.id },
      text: "",
      attachments: [],
      createdAt: now,
    };
    conversation.messages.push(assistant);
    conversation.status = "running";
    conversation.error = undefined;
    save(context, conversation, request.uploads);
    const controller = new AbortController();
    const timeout = pausableTimeout(context.config.timeoutSeconds * 1000, () =>
      controller.abort(new Error("Agent response timed out")),
    );
    const titleSignal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(8_000),
    ]);
    const generateTitle = this.runtime.title?.bind(this.runtime);
    const titleTask =
      request.isNew && generateTitle
        ? withAbortSignal(
            titleSignal,
            Promise.resolve().then(() =>
              generateTitle({
                model,
                message: request.message,
                attachmentNames: request.uploads.map(({ name }) => name),
                signal: titleSignal,
              }),
            ),
          )
            .then((candidate) => {
              const title = generatedTitle(candidate);
              if (!title || titleSignal.aborted) return;
              conversation.title = title;
              save(context, conversation);
            })
            .catch(() => {
              // A title failure does not affect the user's answer.
            })
        : Promise.resolve();
    let calls = 0;
    const { gate } = request;
    const turn = {
      conversationId: conversation.id,
      messageId: userMessageId,
      ...(request.principalId && { principalId: request.principalId }),
    };
    let streamSaveTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleStreamSave = () => {
      if (streamSaveTimer !== undefined) return;
      streamSaveTimer = setTimeout(() => {
        streamSaveTimer = undefined;
        save(context, conversation);
      }, 300);
    };
    const pendingTools = new Set<Promise<unknown>>();
    // Every later model call carries every earlier result, so a task step that
    // nobody watches keeps each one small: the cost grows with the square.
    const outputLimit = gate ? 8_000 : 24_000;
    const done = this.runtime
      .turn({
        context: { ...context, config: { ...context.config, model } },
        conversation,
        focusServiceIds: request.focusServiceIds,
        chat: request.chat,
        headless: Boolean(gate),
        onUsage: hooks.onUsage,
        onCost: hooks.onCost,
        session: request.session,
        signal: controller.signal,
        execute: (name, raw) => {
          const pending = (async () => {
            controller.signal.throwIfAborted();
            if (
              !context.config.allowActionExecution &&
              (name === "execute_action" || name === "execute_plugin_action")
            )
              throw new PluginRequestError(
                "Agent action execution is disabled",
                403,
              );
            if (++calls > context.config.maxToolCalls) {
              controller.abort(new Error("Agent tool call limit reached"));
              throw new Error("Tool call limit reached");
            }
            const tool: Tool = {
              id: crypto.randomUUID(),
              messageId: assistant.id,
              name,
              input: boundOutput(raw, outputLimit, secrets),
              status: "running",
            };
            conversation.tools.push(tool);
            save(context, conversation);
            /** Set while a gated call runs, so its end is always reported. */
            let gated = false;
            const report = async (ok: boolean, output: unknown) => {
              if (!gated) return;
              gated = false;
              await gate
                ?.after({ callId: tool.id, tool: name }, ok, output)
                .catch((cause) =>
                  // The provider keeps the intent open and checks for itself.
                  context.logger.warn("Could not report a task operation", {
                    error: failureMessage(cause, secrets),
                  }),
                );
            };
            /** What the gate is asked, once the call is known to be one. */
            const passGate = async (safe?: boolean) => {
              if (!gate) return;
              const verdict = await gate.before({
                callId: tool.id,
                tool: name,
                input: tool.input,
                ...(safe === undefined ? {} : { safe }),
              });
              controller.signal.throwIfAborted();
              if (verdict.decision === "allow") {
                gated = true;
                return;
              }
              if (verdict.decision === "reuse") {
                tool.output = boundOutput(
                  verdict.output,
                  outputLimit,
                  secrets,
                  context.config.sensitiveColumns,
                );
                tool.status = "completed";
              } else {
                tool.output = { error: verdict.message };
                tool.status = "declined";
                if (verdict.stop)
                  // Deferred, so the model's own call gets its answer first.
                  queueMicrotask(() =>
                    controller.abort(new Error("The task stopped this step")),
                  );
              }
              return { output: tool.output };
            };
            try {
              let safe: boolean | undefined;
              const refusal = forbiddenCall(
                { own: context.pluginId, tasks: context.config.tasks.plugin },
                name,
                raw,
                Boolean(gate),
              );
              if (refusal) throw new PluginRequestError(refusal, 403);
              if (
                name === "execute_action" ||
                name === "execute_plugin_action"
              ) {
                const target = await actionTarget(context, name, raw);
                safe = target.safe;
                // A chat has no mode switch, and a click for every harmless
                // step would make longer work unusable there. A task carries
                // its own list of what was agreed, which full access must
                // not widen.
                const { fullAccess, allowAutoMode } = context.config;
                const inChat =
                  fullAccess && allowAutoMode && !request.approved
                    ? "all"
                    : "safe";
                const mode = request.chat
                  ? inChat
                  : approvalMode(context, ownerId);
                if (gate) {
                  // The provider cannot judge an input it sees only in part.
                  if (!target.safe && isTruncatedEvidence(tool.input)) {
                    tool.status = "declined";
                    tool.output = {
                      error:
                        "This action's input is too large to check, so it was not run. Ask for a smaller request.",
                    };
                    return tool.output;
                  }
                } else if (
                  needsApproval(mode, target) &&
                  !request.approved?.has(actionKey(raw))
                ) {
                  const found = await target.preview();
                  const preview = found && shownPreview(found, secrets);
                  // Without a preview the person reads the bounded copy of
                  // the input. When that copy was cut short they could not
                  // see what they approve, so nothing runs.
                  if (!preview && isTruncatedEvidence(tool.input)) {
                    tool.status = "declined";
                    tool.output = {
                      error:
                        "This action's input is too large to show for approval, so it was not run. Ask for a smaller request.",
                    };
                    return tool.output;
                  }
                  tool.status = "waiting";
                  tool.approval = {
                    safe: target.safe,
                    summary: target.summary,
                    ...(preview ? { preview } : {}),
                  };
                  timeout.pause();
                  const asked = this.approvals.wait(
                    tool.id,
                    { ownerId, conversationId: conversation.id },
                    controller.signal,
                  );
                  save(context, conversation);
                  hooks.onWaiting?.(tool, conversation);
                  const answer = await asked.finally(() => timeout.resume());
                  if (answer !== "once" && answer !== "always") {
                    tool.status = "declined";
                    tool.output = {
                      error:
                        answer === "decline"
                          ? "The user declined this action. Nothing changed. Do not retry it."
                          : "Nobody approved this action. Nothing changed.",
                    };
                    return tool.output;
                  }
                  tool.status = "running";
                  save(context, conversation);
                  controller.signal.throwIfAborted();
                }
              }
              if (
                gate &&
                (name === "query_plugin_resource" ||
                  name === "execute_plugin_action")
              ) {
                const { pluginId } = Object(raw) as { pluginId?: unknown };
                const open =
                  pluginId === context.pluginId ||
                  pluginId === context.config.tasks.plugin;
                // The host checks no person for a plugin, so without a
                // confirmed one only the assistant and the tasks are open.
                const identity = turn.principalId
                  ? await gate.identify()
                  : { refusal: "This step acts for no confirmed person." };
                if (identity.refusal && (turn.principalId || !open)) {
                  tool.status = "declined";
                  tool.output = {
                    error: `${identity.refusal} It may not use this plugin.`,
                  };
                  return tool.output;
                }
              }
              const settled = await passGate(safe);
              if (settled) return settled.output;
              const output = await withAbortSignal(
                controller.signal,
                withTurn(turn, () =>
                  withOrigin(request.origin, async () =>
                    // Only the turn knows which conversation's files these are.
                    name === "read_attachment"
                      ? readAttachment(context, conversation, raw)
                      : executeTool(context, [], name, raw, controller.signal),
                  ),
                ),
              );
              recordAccess(conversation, name, raw, output);
              tool.output = boundOutput(
                output,
                outputLimit,
                secrets,
                context.config.sensitiveColumns,
              );
              await report(true, tool.output);
              controller.signal.throwIfAborted();
              tool.status = "completed";
              return tool.output;
            } catch (cause) {
              const error = failureMessage(cause, secrets);
              context.logger.warn(`The ${name} tool failed`, { error });
              tool.status = "error";
              tool.output = {
                error,
              };
              await report(false, tool.output);
              throw new Error(error);
            } finally {
              save(context, conversation);
            }
          })();
          pendingTools.add(pending);
          void pending.then(
            () => pendingTools.delete(pending),
            () => pendingTools.delete(pending),
          );
          return pending;
        },
        onText: (text) => {
          assistant.text = text;
          if (assistant.text.length > 250_000)
            controller.abort(new Error("Agent response exceeds size limit"));
          scheduleStreamSave();
          hooks.onText?.(text);
        },
      })
      .then(() => {
        conversation.status = "idle";
      })
      .catch((cause) => {
        conversation.status = "error";
        if (controller.signal.aborted) {
          conversation.error = "Response stopped or timed out.";
          return;
        }
        const error = failureMessage(cause, modelSecrets(context.config));
        context.logger.error("An agent turn failed", { error });
        conversation.error = `The agent could not complete this response: ${error}`;
        // Terminate any remaining provider activity before releasing the turn lock.
        if (!controller.signal.aborted) controller.abort();
      })
      .then(async () => {
        // Drain already-authorized callbacks before another turn can mutate this conversation.
        await Promise.allSettled([...pendingTools, titleTask]);
        if (streamSaveTimer !== undefined) clearTimeout(streamSaveTimer);
        streamSaveTimer = undefined;
        timeout.stop();
        this.active.delete(conversation.id);
        save(context, conversation);
        hooks.onSettled?.(conversation);
      });
    this.active.set(conversation.id, { controller, done, ownerId });
    return { conversationId: conversation.id, done };
  }
}

/** Remembers which services and plugins a conversation has seen. */
function recordAccess(
  conversation: Conversation,
  name: string,
  raw: unknown,
  output: unknown,
) {
  if (
    raw &&
    typeof raw === "object" &&
    "serviceId" in raw &&
    typeof raw.serviceId === "string"
  )
    conversation.accessedServiceIds.push(raw.serviceId);
  if (
    raw &&
    typeof raw === "object" &&
    "pluginId" in raw &&
    typeof raw.pluginId === "string"
  )
    conversation.accessedPluginIds.push(raw.pluginId);
  if (
    output &&
    typeof output === "object" &&
    "items" in output &&
    Array.isArray(output.items)
  ) {
    for (const item of output.items) {
      if (item && typeof item === "object") {
        if (name === "read_resources_batch" && item.status !== "completed")
          continue;
        const id = name === "list_services" ? item.id : item.serviceId;
        if (typeof id === "string") conversation.accessedServiceIds.push(id);
      }
    }
  }
  conversation.accessedServiceIds = [
    ...new Set(conversation.accessedServiceIds),
  ];
  if (
    name === "list_plugins" &&
    output &&
    typeof output === "object" &&
    "plugins" in output &&
    Array.isArray(output.plugins)
  )
    for (const plugin of output.plugins)
      if (
        plugin &&
        typeof plugin === "object" &&
        "id" in plugin &&
        typeof plugin.id === "string"
      )
        conversation.accessedPluginIds.push(plugin.id);
  conversation.accessedPluginIds = [...new Set(conversation.accessedPluginIds)];
}
