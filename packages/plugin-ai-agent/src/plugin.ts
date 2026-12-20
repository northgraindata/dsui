import {
  defineAction,
  defineComponent,
  definePlugin,
  defineResource,
  defineSlot,
  type PluginContext,
  PluginRequestError,
  type PluginServiceSummary,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import { type AgentRuntime, AiSdkRuntime } from "./agent/agent";
import { approvalModes } from "./agent/approvals";
import {
  availableToolNames,
  type Config,
  type Conversation,
  configSchema,
  toolDescriptions,
} from "./agent/model";
import { configuredModels, selectModel } from "./agent/model-config";
import { TurnRunner } from "./agent/turn";
import {
  attachmentUploadSchema,
  MAX_ATTACHMENTS,
  MAX_CONVERSATION_ATTACHMENT_BYTES,
} from "./attachments/attachments";
import { validateAttachments } from "./attachments/validation";
import { cardOf, drawCard } from "./cards/cards";
import { ChatBridge } from "./chat/bridge";
import { mentionServices, serviceMentions } from "./chat/mentions";
import { currentOrigin } from "./chat/origin";
import { replyInputSchema, resolveReply } from "./chat/replies";
import { taskSchema, updateSchema } from "./chat/task";
import { conversationTitle } from "./chat/title";
import { DiscordTransport } from "./chat/transports/discord";
import { Relay } from "./chat/transports/relay";
import { SlackTransport } from "./chat/transports/slack";
import type { ChatTransport } from "./chat/transports/types";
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
import { currentPress } from "./tasks/press";
import { progressSchema, requireChat } from "./tasks/progress";
import { runStep, sessionSchema, stepSchema } from "./tasks/steps";
import { currentTurn } from "./tasks/turn-context";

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

function chatTransports({ chat }: Config): ChatTransport[] {
  const own: ChatTransport[] = [
    ...(chat.slack ? [new SlackTransport(chat.slack)] : []),
    ...(chat.discord ? [new DiscordTransport(chat.discord)] : []),
  ];
  if (!chat.relay) return own;
  const relay = new Relay(chat.relay);
  return [
    ...own,
    ...chat.relay.providers
      .filter((name) => !own.some((item) => item.provider === name))
      .map((name) => relay.transport(name)),
  ];
}

export function createAiAgentPlugin(
  runtime: AgentRuntime = new AiSdkRuntime(),
  { approvalTimeoutMs = 15 * 60_000 }: { approvalTimeoutMs?: number } = {},
) {
  const turns = new TurnRunner(runtime, approvalTimeoutMs);
  let chat: ChatBridge | undefined;
  let host: PluginContext<Config> | undefined;
  const load = (context: PluginContext<Config>, id: string) => {
    const conversation = turns.load(context, id);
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
    setup(registry, config) {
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
      // Where the running turn was asked from. Null outside Slack and Discord.
      registry.resource(
        defineResource({
          id: "current-chat",
          input: z.object({}),
          query: () => currentOrigin() ?? null,
        }),
      );
      const bridge = () => {
        // The model sees these actions too, and must not start turns or post.
        if (currentOrigin())
          throw new PluginRequestError(
            "Plugins run this on a schedule; answer in this thread instead",
            403,
          );
        if (!chat)
          throw new PluginRequestError(
            "Connect Slack or Discord to the AI assistant first",
            409,
          );
        return chat;
      };
      registry.action(
        defineAction({
          id: "run-task",
          input: taskSchema,
          permission: "execute",
          run: (task) => bridge().runTask(task),
        }),
      );
      registry.action(
        defineAction({
          id: "post-update",
          input: updateSchema,
          permission: "execute",
          run: async (update) => {
            await bridge().postUpdate(update);
            return { posted: true };
          },
        }),
      );
      // For the task provider. The model is kept away from the actions.
      registry.resource(
        defineResource({
          id: "current-turn",
          input: z.object({}),
          query: () => currentTurn() ?? null,
        }),
      );
      registry.resource(
        defineResource({
          id: "current-press",
          input: z.object({}),
          query: () => currentPress() ?? null,
        }),
      );
      registry.resource(
        defineResource({
          id: "task-capabilities",
          input: z.object({}),
          query: () => ({
            allowAutoMode: config.allowAutoMode,
            allowActionExecution: config.allowActionExecution,
          }),
        }),
      );
      registry.action(
        defineAction({
          id: "run-step",
          input: stepSchema,
          permission: "execute",
          run: (step) => {
            if (!host)
              throw new PluginRequestError("The assistant is stopped", 409);
            return runStep(host, turns, step);
          },
        }),
      );
      registry.action(
        defineAction({
          id: "run-session",
          input: sessionSchema,
          permission: "execute",
          run: (session) => {
            if (!host)
              throw new PluginRequestError("The assistant is stopped", 409);
            return runStep(host, turns, session, true);
          },
        }),
      );
      registry.action(
        defineAction({
          id: "post-progress",
          input: progressSchema,
          permission: "execute",
          run: async (progress) => {
            await requireChat(chat).postProgress(progress);
            return {};
          },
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
          if (turns.isRunning(conversation.id))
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
        id: "card",
        permission: "inspect",
        input: z.object({
          conversationId: z.string(),
          toolId: z.string().uuid(),
        }),
        handler: async (context, input) => {
          const conversation = load(context, input.conversationId);
          for (const id of new Set(conversation.accessedServiceIds))
            await context.access.require(id, "inspect");
          for (const id of new Set(conversation.accessedPluginIds))
            await requirePluginInspect(context, id);
          const tool = conversation.tools.find(
            (item) => item.id === input.toolId,
          );
          const card = tool && cardOf(tool);
          if (!card) throw new PluginRequestError("Card not found", 404);
          return { data: (await drawCard(context, card)).toString("base64") };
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
          turns.admit(ownerId, context.config.requestsPerMinute);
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
          if (turns.isRunning(conversation.id))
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
          return {
            conversationId: turns.start(context, {
              conversation,
              isNew: !input.conversationId,
              ownerId,
              model,
              message: input.message,
              replyTo,
              uploads: attachments.map((attachment) => ({
                ...attachment,
                id: crypto.randomUUID(),
              })),
              focusServiceIds: mentionedIds,
            }).conversationId,
          };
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
                turns.answer(input.conversationId, input.toolId, "decline");
                throw error;
              }
          }
          if (!turns.answer(input.conversationId, input.toolId, input.decision))
            throw new PluginRequestError(
              "This action is no longer waiting for approval",
              409,
            );
          if (input.decision === "always") {
            setApprovalMode(context, "all");
            turns.approvals.release(owner(context));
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
          if (input.mode === "all") turns.approvals.release(owner(context));
          return approvalSummary(context);
        },
      });
      registry.procedure({
        id: "cancel",
        permission: "inspect",
        input: z.object({ conversationId: z.string() }),
        handler: (context, input) => {
          read(context, input.conversationId);
          turns.cancel(input.conversationId, "Stopped by user");
          return { stopped: true };
        },
      });
    },
    start: (context) => {
      host = context;
      const transports = chatTransports(context.config);
      if (!transports.length) return;
      chat = new ChatBridge(turns, context, transports);
      chat.start();
    },
    stop: async () => {
      host = undefined;
      await chat?.stop();
      await turns.stop();
    },
  });
}
export default createAiAgentPlugin();
