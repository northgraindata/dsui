import {
  defineComponent,
  definePlugin,
  defineSlot,
  type PluginContext,
  PluginRequestError,
  type PluginServiceSummary,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import { type AgentRuntime, AiSdkRuntime } from "./agent/agent";
import {
  actionTarget,
  approvalModes,
  needsApproval,
  PendingApprovals,
  pausableTimeout,
} from "./agent/approvals";
import {
  availableToolNames,
  type Config,
  type Conversation,
  configSchema,
  toolDescriptions,
} from "./agent/model";
import {
  configuredModels,
  modelSecrets,
  selectModel,
} from "./agent/model-config";
import {
  boundOutput,
  executeTool,
  isTruncatedEvidence,
  withAbortSignal,
} from "./agent/tools";
import {
  attachmentUploadSchema,
  MAX_ATTACHMENTS,
  MAX_CONVERSATION_ATTACHMENT_BYTES,
} from "./attachments/attachments";
import { validateAttachments } from "./attachments/validation";
import { mentionServices, serviceMentions } from "./chat/mentions";
import { replyInputSchema, resolveReply } from "./chat/replies";
import { conversationTitle, generatedTitle } from "./chat/title";
import { iconUrl } from "./logo";
import {
  approvalMode,
  history,
  owner,
  read,
  readAttachmentData,
  save,
  setApprovalMode,
} from "./storage/database";

const launcher = defineComponent({
  id: "ai-agent/launcher",
  path: "./browser",
});
const drawer = defineComponent({
  id: "ai-agent/drawer",
  path: "./browser",
});

async function requirePluginInspect(
  context: PluginContext<Config>,
  pluginId: string,
) {
  if (!(await context.plugins.get(pluginId)))
    throw new PluginRequestError("Plugin access is unavailable", 403);
}

function approvalSummary(context: PluginContext<Config>) {
  return {
    mode: approvalMode(context, owner(context)),
    autoModeAllowed: context.config.allowAutoMode,
  };
}

function requireAutoMode(context: PluginContext<Config>) {
  if (!context.config.allowAutoMode)
    throw new PluginRequestError(
      '"Always allow" is turned off by your administrator',
      403,
    );
}

export function createAiAgentPlugin(
  runtime: AgentRuntime = new AiSdkRuntime(),
  { approvalTimeoutMs = 15 * 60_000 }: { approvalTimeoutMs?: number } = {},
) {
  const pendingApprovals = new PendingApprovals(approvalTimeoutMs);
  const active = new Map<
    string,
    { controller: AbortController; done: Promise<void>; ownerId: string }
  >();
  const requests = new Map<string, number[]>();
  let globalRequests: number[] = [];
  const maxRequestsPerMinuteGlobal = 30;
  const maxConcurrentTurns = 8;
  const load = (context: PluginContext<Config>, id: string) => {
    const conversation = read(context, id);
    if (conversation.title === "New chat") {
      const firstMessage = conversation.messages.find(
        (message) => message.role === "user",
      );
      const title = conversationTitle(
        firstMessage?.text ?? "",
        firstMessage?.attachments.map(({ name }) => name) ?? [],
      );
      if (title !== conversation.title) {
        conversation.title = title;
        save(context, conversation);
      }
    }

    if (conversation.status === "running" && !active.has(id)) {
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
  };
  return definePlugin({
    metadata: {
      id: "ai-agent",
      name: "AI assistant",
      version: "0.1.0",
      apiVersion: 1,
      category: "AI",
      iconUrl,
    },
    configSchema,
    setup(registry) {
      registry.slot(
        defineSlot({
          id: "launcher",
          slot: "app.shell.actions",
          render: () => launcher(),
        }),
      );
      registry.slot(
        defineSlot({
          id: "chat-drawer",
          slot: "overlay",
          presentation: { mode: "drawer", label: "AI assistant", width: 560 },
          render: () => drawer(),
        }),
      );
      registry.procedure({
        id: "state",
        permission: "inspect",
        input: z.object({
          conversationId: z.string().optional(),
          includeServices: z.boolean().default(true),
          includeHistory: z.boolean().default(true),
        }),
        handler: async (context, input) => {
          const conversation = input.conversationId
            ? load(context, input.conversationId)
            : undefined;
          if (conversation)
            for (const id of new Set(conversation.accessedServiceIds))
              await context.access.require(id, "inspect");
          if (conversation)
            for (const id of new Set(conversation.accessedPluginIds))
              await requirePluginInspect(context, id);
          const services: PluginServiceSummary[] = [];
          if (input.includeServices) {
            let cursor: string | undefined;
            do {
              const page = await context.services.list({ cursor, limit: 100 });
              services.push(...page.items);
              cursor = page.nextCursor;
            } while (cursor);
          }
          const models = configuredModels(context.config);
          const currentModel =
            models.find((model) => model.key === conversation?.modelKey) ??
            models[0] ??
            context.config.model;
          return {
            configured: models.length > 0,
            model: {
              provider: currentModel.provider,
              id: currentModel.id,
            },
            models: models.map(({ key, label, provider, id }) => ({
              key,
              label,
              provider,
              id,
            })),
            services,
            conversations: input.includeHistory ? await history(context) : [],
            conversation,
            // Absent when actions are off: there is nothing to approve.
            approvals: context.config.allowActionExecution
              ? approvalSummary(context)
              : undefined,
            tools: availableToolNames(context.config.allowActionExecution).map(
              (name) => ({
                name,
                description: toolDescriptions[name],
              }),
            ),
          };
        },
      });
      registry.procedure({
        id: "rename",
        permission: "inspect",
        input: z.object({
          conversationId: z.string().min(1),
          title: z
            .string()
            .trim()
            .min(1)
            .max(70)
            .regex(/^[^\r\n]+$/),
        }),
        handler: async (context, input) => {
          const conversation = load(context, input.conversationId);
          for (const id of new Set(conversation.accessedServiceIds))
            await context.access.require(id, "inspect");
          for (const id of new Set(conversation.accessedPluginIds))
            await requirePluginInspect(context, id);
          // A running turn holds its own snapshot and would overwrite the rename.
          if (active.has(conversation.id))
            throw new PluginRequestError(
              "Wait for the response to finish before renaming this chat",
              409,
            );
          conversation.title = input.title;
          save(context, conversation);
          return { conversationId: conversation.id, title: conversation.title };
        },
      });
      registry.procedure({
        id: "attachment",
        permission: "inspect",
        input: z.object({
          conversationId: z.string(),
          attachmentId: z.string().uuid(),
        }),
        handler: async (context, input) => {
          const conversation = load(context, input.conversationId);
          for (const id of new Set(conversation.accessedServiceIds))
            await context.access.require(id, "inspect");
          for (const id of new Set(conversation.accessedPluginIds))
            await requirePluginInspect(context, id);
          if (
            !conversation.messages.some((message) =>
              message.attachments.some(
                (attachment) => attachment.id === input.attachmentId,
              ),
            )
          )
            throw new PluginRequestError("Attachment not found", 404);
          return {
            data: readAttachmentData(
              context,
              conversation.id,
              input.attachmentId,
            ),
          };
        },
      });
      registry.procedure({
        id: "send",
        permission: "inspect",
        input: z
          .object({
            conversationId: z.string().optional(),
            modelKey: z.string().min(1).max(64).optional(),
            message: z.string().trim().max(16_000),
            replyTo: replyInputSchema.optional(),
            attachments: z
              .array(attachmentUploadSchema)
              .max(MAX_ATTACHMENTS)
              .default([]),
            serviceIds: z.array(z.string().min(1)).max(100).default([]),
          })
          .refine(
            (input) => Boolean(input.message || input.attachments.length),
            "Add a message or attachment",
          ),
        handler: async (context, input) => {
          const ownerId = owner(context);
          const nowMs = Date.now();
          const recent = (requests.get(ownerId) ?? []).filter(
            (timestamp) => nowMs - timestamp < 60_000,
          );
          globalRequests = globalRequests.filter(
            (timestamp) => nowMs - timestamp < 60_000,
          );
          if (recent.length >= context.config.requestsPerMinute)
            throw new PluginRequestError(
              "Too many agent requests. Please wait a minute and try again.",
              429,
            );
          if (globalRequests.length >= maxRequestsPerMinuteGlobal)
            throw new PluginRequestError(
              "The agent has reached its request limit. Please try again later.",
              429,
            );
          if (
            [...active.values()].filter((run) => run.ownerId === ownerId)
              .length >= 1
          )
            throw new PluginRequestError(
              "An agent response is already running for this account",
              429,
            );
          if (active.size >= maxConcurrentTurns)
            throw new PluginRequestError(
              "The agent is busy. Please try again shortly.",
              429,
            );
          recent.push(nowMs);
          globalRequests.push(nowMs);
          while (requests.size >= 10_000) {
            const oldest = requests.keys().next().value;
            if (!oldest) break;
            requests.delete(oldest);
          }
          requests.set(ownerId, recent);
          const attachments = input.attachments ?? [];
          const conversation: Conversation = input.conversationId
            ? load(context, input.conversationId)
            : {
                id: crypto.randomUUID(),
                ownerId: owner(context),
                title: conversationTitle(
                  input.message,
                  attachments.map(({ name }) => name),
                ),
                serviceIds: input.serviceIds ?? [],
                accessedServiceIds: [],
                accessedPluginIds: [],
                status: "idle",
                messages: [],
                tools: [],
              };
          const model = selectModel(
            context.config,
            input.modelKey ?? conversation.modelKey,
          );
          const secrets = modelSecrets(context.config);
          if (active.has(conversation.id))
            throw new PluginRequestError("A response is already running", 409);
          const replyTo = resolveReply(conversation.messages, input.replyTo);
          validateAttachments(attachments);
          const previousBytes = conversation.messages.reduce(
            (sum, message) =>
              sum +
              message.attachments.reduce(
                (size, attachment) => size + attachment.size,
                0,
              ),
            0,
          );
          if (
            previousBytes +
              attachments.reduce(
                (sum, attachment) => sum + attachment.size,
                0,
              ) >
            MAX_CONVERSATION_ATTACHMENT_BYTES
          )
            throw new PluginRequestError(
              "This chat has reached its 50 MB attachment limit. Start a new chat to attach more files.",
              422,
            );
          const services: PluginServiceSummary[] = [];
          if (input.message.includes("@")) {
            let cursor: string | undefined;
            do {
              const page = await context.services.list({ cursor, limit: 100 });
              services.push(...page.items);
              cursor = page.nextCursor;
            } while (cursor);
          }
          const mentions = serviceMentions(
            input.message,
            mentionServices(services),
          );
          const unknownMention = mentions.find((mention) => !mention.service);
          if (unknownMention)
            throw new PluginRequestError(
              `Service mention not found or accessible: @${unknownMention.handle}`,
              422,
            );
          const mentionedIds = [
            ...new Set(
              mentions.flatMap((mention) =>
                mention.service ? [mention.service.id] : [],
              ),
            ),
          ];
          // Chat turns always have workspace scope. Mentions guide the agent's
          // first look, but never prevent it from inspecting other services.
          for (const id of new Set([
            ...conversation.accessedServiceIds,
            ...mentionedIds,
          ]))
            await context.access.require(id, "inspect");
          for (const id of new Set(conversation.accessedPluginIds))
            await requirePluginInspect(context, id);
          if (active.has(conversation.id))
            throw new PluginRequestError("A response is already running", 409);
          conversation.accessedServiceIds = [
            ...new Set([...conversation.accessedServiceIds, ...mentionedIds]),
          ];
          conversation.serviceIds = [];
          conversation.modelKey = model.key;
          const uploads = attachments.map((attachment) => ({
            ...attachment,
            id: crypto.randomUUID(),
          }));
          const now = new Date().toISOString();
          conversation.messages.push({
            id: crypto.randomUUID(),
            role: "user",
            text: input.message,
            ...(replyTo ? { replyTo } : {}),
            attachments: uploads.map(({ id, name, mediaType, size }) => ({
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
          save(context, conversation, uploads);
          const controller = new AbortController();
          const timeout = pausableTimeout(
            context.config.timeoutSeconds * 1000,
            () => controller.abort(new Error("Agent response timed out")),
          );
          const titleSignal = AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(8_000),
          ]);
          const generateTitle = runtime.title?.bind(runtime);
          const titleTask =
            !input.conversationId && generateTitle
              ? withAbortSignal(
                  titleSignal,
                  Promise.resolve().then(() =>
                    generateTitle({
                      model,
                      message: input.message,
                      attachmentNames: uploads.map(({ name }) => name),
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
          let streamSaveTimer: ReturnType<typeof setTimeout> | undefined;
          const scheduleStreamSave = () => {
            if (streamSaveTimer !== undefined) return;
            streamSaveTimer = setTimeout(() => {
              streamSaveTimer = undefined;
              save(context, conversation);
            }, 300);
          };
          const pendingTools = new Set<Promise<unknown>>();
          const done = runtime
            .turn({
              context: { ...context, config: { ...context.config, model } },
              conversation,
              focusServiceIds: mentionedIds,
              signal: controller.signal,
              execute: (name, raw) => {
                const pending = (async () => {
                  controller.signal.throwIfAborted();
                  if (
                    !context.config.allowActionExecution &&
                    (name === "execute_action" ||
                      name === "execute_plugin_action")
                  )
                    throw new PluginRequestError(
                      "Agent action execution is disabled",
                      403,
                    );
                  if (++calls > context.config.maxToolCalls) {
                    controller.abort(
                      new Error("Agent tool call limit reached"),
                    );
                    throw new Error("Tool call limit reached");
                  }
                  const tool: Conversation["tools"][number] = {
                    id: crypto.randomUUID(),
                    messageId: assistant.id,
                    name,
                    input: boundOutput(raw, 24_000, secrets),
                    status: "running",
                  };
                  conversation.tools.push(tool);
                  save(context, conversation);
                  try {
                    if (
                      name === "execute_action" ||
                      name === "execute_plugin_action"
                    ) {
                      const target = await actionTarget(context, name, raw);
                      if (
                        needsApproval(approvalMode(context, ownerId), target)
                      ) {
                        // The card shows the bounded copy of the input. When that
                        // copy was cut short the user could not see what they
                        // approve, so nothing runs.
                        if (isTruncatedEvidence(tool.input)) {
                          tool.status = "declined";
                          tool.output = {
                            error:
                              "This action's input is too large to show for approval, so it was not run. Ask for a smaller request.",
                          };
                          return tool.output;
                        }
                        tool.status = "waiting";
                        tool.approval = { safe: target.safe };
                        timeout.pause();
                        const asked = pendingApprovals.wait(
                          tool.id,
                          { ownerId, conversationId: conversation.id },
                          controller.signal,
                        );
                        save(context, conversation);
                        const answer = await asked.finally(() =>
                          timeout.resume(),
                        );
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
                    const output = await withAbortSignal(
                      controller.signal,
                      executeTool(context, [], name, raw, controller.signal),
                    );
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
                          if (
                            name === "read_resources_batch" &&
                            item.status !== "completed"
                          )
                            continue;
                          const id =
                            name === "list_services" ? item.id : item.serviceId;
                          if (typeof id === "string")
                            conversation.accessedServiceIds.push(id);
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
                    conversation.accessedPluginIds = [
                      ...new Set(conversation.accessedPluginIds),
                    ];
                    tool.output = boundOutput(
                      output,
                      24_000,
                      secrets,
                      context.config.sensitiveColumns,
                    );
                    controller.signal.throwIfAborted();
                    tool.status = "completed";
                    return tool.output;
                  } catch (cause) {
                    const error =
                      cause instanceof PluginRequestError
                        ? cause.message
                        : "Resource unavailable or access denied";
                    tool.status = "error";
                    tool.output = {
                      error,
                    };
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
                  controller.abort(
                    new Error("Agent response exceeds size limit"),
                  );
                scheduleStreamSave();
              },
            })
            .then(() => {
              conversation.status = "idle";
            })
            .catch(() => {
              conversation.status = "error";
              conversation.error = controller.signal.aborted
                ? "Response stopped or timed out."
                : "The agent could not complete this response. Check the model, provider and API key.";
              // Terminate any remaining provider activity before releasing the turn lock.
              if (!controller.signal.aborted) controller.abort();
            })
            .then(async () => {
              // Drain already-authorized callbacks before another turn can mutate this conversation.
              await Promise.allSettled([...pendingTools, titleTask]);
              if (streamSaveTimer !== undefined) clearTimeout(streamSaveTimer);
              streamSaveTimer = undefined;
              timeout.stop();
              active.delete(conversation.id);
              save(context, conversation);
            });
          active.set(conversation.id, { controller, done, ownerId });
          return { conversationId: conversation.id };
        },
      });
      // Procedures are not actions, so the model cannot list or call these.
      registry.procedure({
        id: "decide",
        permission: "inspect",
        input: z.object({
          conversationId: z.string(),
          toolId: z.string(),
          decision: z.enum(["once", "always", "decline"]),
        }),
        handler: async (context, input) => {
          const conversation = read(context, input.conversationId);
          // "Always allow" is the automatic mode, not an answer about one call.
          if (input.decision === "always") requireAutoMode(context);
          if (input.decision !== "decline") {
            // The held action resumes with the role the turn started with. The
            // person approving it may have lost that role since, so check what
            // they can do now.
            const held = conversation.tools.find(
              (tool) => tool.id === input.toolId,
            );
            const args = Object(held?.input) as Record<string, unknown>;
            if (
              held?.name === "execute_action" &&
              typeof args.serviceId === "string"
            )
              try {
                await context.access.require(args.serviceId, "execute");
              } catch (error) {
                pendingApprovals.answer(
                  input.conversationId,
                  input.toolId,
                  "decline",
                );
                throw error;
              }
          }
          if (
            !pendingApprovals.answer(
              input.conversationId,
              input.toolId,
              input.decision,
            )
          )
            throw new PluginRequestError(
              "This action is no longer waiting for approval",
              409,
            );
          if (input.decision === "always") {
            setApprovalMode(context, "all");
            pendingApprovals.release(owner(context));
          }
          return { decided: true };
        },
      });
      registry.procedure({
        id: "approvals",
        permission: "inspect",
        input: z.object({ mode: z.enum(approvalModes) }),
        handler: (context, input) => {
          if (input.mode === "all") requireAutoMode(context);
          setApprovalMode(context, input.mode);
          if (input.mode === "all") pendingApprovals.release(owner(context));
          return approvalSummary(context);
        },
      });
      registry.procedure({
        id: "cancel",
        permission: "inspect",
        input: z.object({ conversationId: z.string() }),
        handler: (context, input) => {
          read(context, input.conversationId);
          active
            .get(input.conversationId)
            ?.controller.abort(new Error("Stopped by user"));
          return { stopped: true };
        },
      });
    },
    stop: async () => {
      for (const run of active.values()) run.controller.abort();
      await Promise.allSettled([...active.values()].map((run) => run.done));
    },
  });
}
export default createAiAgentPlugin();
