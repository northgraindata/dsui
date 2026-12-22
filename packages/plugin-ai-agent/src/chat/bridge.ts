import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import { isRequestError } from "../agent/errors";
import type { Config, Conversation } from "../agent/model";
import { configuredModels, selectModel } from "../agent/model-config";
import type { TurnRunner } from "../agent/turn";
import { MAX_CONVERSATION_ATTACHMENT_BYTES } from "../attachments/attachments";
import { drawCards } from "../cards/cards";
import { owner, save } from "../storage/database";
import { findThread, linkThread, unlinkThread } from "../storage/threads";
import { type Progress, TaskProgress } from "../tasks/progress";
import { afterClear, CLEAR_MARKER, isClearCommand } from "./clear";
import { debugFooter } from "./debug";
import { chatUploads } from "./files";
import type { ChatOrigin } from "./origin";
import { Reply } from "./reply";
import type { Task, Update } from "./task";
import { type Asker, postUpdate, reach, runTask, type TaskHost } from "./tasks";
import { conversationTitle } from "./title";
import type {
  ButtonPress,
  ChatProvider,
  ChatTransport,
  IncomingMessage,
  ReplyTarget,
  Surroundings,
} from "./transports/types";
import { WELCOME } from "./welcome";

type Tool = Conversation["tools"][number];

export type ChatStatus = {
  provider: ChatProvider;
  status: "connected" | "failed";
};

type Request = {
  transport: ChatTransport;
  message: IncomingMessage;
  target: ReplyTarget;
  key: string;
  /** The conversation this thread already has. */
  conversationId: string | undefined;
};

type Approval = {
  transport: ChatTransport;
  requesterId: string;
  conversationId: string;
  channelId: string;
  /** Filled once the message with the buttons is posted. */
  messageId: Promise<string>;
  title: string;
  /** Shows the bot at work again once the person has decided. */
  resume: () => void;
};

const STREAM_INTERVAL_MS = 1_500;
/** Platforms without threads keep one conversation per DM until it goes quiet. */
const DIRECT_IDLE_MS = 30 * 60_000;
/** The key's root for a thread the bot opened, which is a channel of its own. */
const OPENED = "opened";

/** Answers chat messages with agent turns, one conversation per thread. */
export class ChatBridge {
  private readonly seen = new Set<string>();
  private readonly approvals = new Map<string, Approval>();
  private readonly statuses = new Map<ChatProvider, ChatStatus>();
  private readonly handling = new Set<Promise<unknown>>();

  private readonly tasks: TaskProgress;

  constructor(
    private readonly turns: TurnRunner,
    private readonly context: PluginContext<Config>,
    private readonly transports: readonly ChatTransport[],
    private readonly streamInterval = STREAM_INTERVAL_MS,
    progressInterval?: number,
  ) {
    this.tasks = new TaskProgress(
      context,
      (provider, channelId) => reach(this.taskHost(), provider, channelId),
      (work) => this.track(work),
      progressInterval,
    );
  }

  /** The message that follows a task in chat. */
  postProgress(progress: Progress) {
    return this.tasks.post(progress);
  }

  /** Connects in the background: a bad token must not hold up the host. */
  start() {
    for (const transport of this.transports) {
      const connect = transport
        .start({
          onMessage: (message) => this.track(this.receive(transport, message)),
          onButton: (press) => this.press(press),
          onJoined: (channelIds) =>
            this.track(this.greet(transport, channelIds)),
        })
        .then(() => {
          this.statuses.set(transport.provider, {
            provider: transport.provider,
            status: "connected",
          });
        })
        .catch((error) => {
          this.statuses.set(transport.provider, {
            provider: transport.provider,
            status: "failed",
          });
          this.context.logger.error(`Could not connect ${transport.provider}`, {
            error: error instanceof Error ? error.message : String(error),
          });
        });
      this.track(connect);
    }
  }

  status() {
    return [...this.statuses.values()];
  }

  /** Says hello in the first channel that takes it. */
  private async greet(transport: ChatTransport, channelIds: readonly string[]) {
    const { allowedChannels } = this.context.config.chat;
    for (const channelId of channelIds) {
      if (allowedChannels.length && !allowedChannels.includes(channelId))
        continue;
      try {
        await transport.post({ channelId }, { text: WELCOME });
        return;
      } catch (error) {
        this.context.logger.warn("Could not say hello in a channel", {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  /**
   * Runs a turn nobody typed and posts its answer, or nothing when there is
   * nothing to report. It acts with the bot's role, whoever calls.
   */
  runTask(task: Task) {
    return runTask(this.taskHost(), task);
  }

  /** A message that needs no thinking, such as what became of a merge. */
  postUpdate(update: Update) {
    return postUpdate(this.taskHost(), update);
  }

  private taskHost(): TaskHost {
    return {
      context: this.context,
      turns: this.turns,
      transports: this.transports,
      ask: (asker, waiting, tool) =>
        this.ask(asker, waiting, tool, () => undefined),
      closeApprovals: (conversation) => this.closeApprovals(conversation),
      postCards: (transport, target, conversation) =>
        this.postCards(transport, target, conversation),
    };
  }

  /** Resolves once everything received so far is handled. */
  async idle() {
    while (this.handling.size) await Promise.all(this.handling);
  }

  async stop() {
    this.tasks.stop();
    await Promise.allSettled(this.transports.map((item) => item.stop()));
  }

  private track(work: Promise<unknown>) {
    const done = work
      .catch((error) =>
        this.context.logger.error("A chat message failed", {
          error: error instanceof Error ? error.message : String(error),
        }),
      )
      .finally(() => this.handling.delete(done));
    this.handling.add(done);
  }

  private async receive(transport: ChatTransport, message: IncomingMessage) {
    const { allowedChannels, role } = this.context.config.chat;
    if (
      allowedChannels.length &&
      (message.direct || !allowedChannels.includes(message.channelId))
    )
      return;
    // Slack reports one mention as two events.
    const id = `${transport.provider}:${message.channelId}:${message.messageId}`;
    if (this.seen.has(id)) return;
    // A DM is one ongoing conversation unless the person threads or replies.
    // So is what a person asks the bot in a channel: their next question
    // continues it until they have been quiet for a while, so "and?" or
    // "continue" does not start from nothing. Say "clear" to start over.
    // A thread the bot opened is a channel of its own in Discord.
    const opened =
      !(message.threadId || message.replyToId || message.direct) &&
      findThread(
        this.context,
        `${transport.provider}:${message.channelId}:${OPENED}`,
      ) !== undefined;
    const ongoing = !(message.threadId || message.replyToId || opened);
    const root =
      message.threadId ??
      message.replyToId ??
      (opened ? OPENED : message.direct ? "dm" : `from:${message.userId}`);
    const key = `${transport.provider}:${message.channelId}:${root}`;
    const idle = ongoing ? DIRECT_IDLE_MS : undefined;
    let thread = findThread(this.context, key, idle);
    // Only a mention brings the bot back into what a person said in a channel.
    if (ongoing && !message.direct && !message.mentioned) thread = undefined;
    if (!(message.mentioned || message.direct || thread)) return;
    this.seen.add(id);
    if (this.seen.size > 2_000)
      this.seen.delete(this.seen.values().next().value ?? id);
    if (!(message.text || message.files?.length)) return;

    const target: ReplyTarget = {
      channelId: message.channelId,
      threadId: message.threadId,
      messageId: message.messageId,
    };
    // "clear" starts over: the marker is what the next question reads back to.
    if (isClearCommand(message.text)) {
      // In a thread or a DM it also ends the conversation held there.
      unlinkThread(this.context, key);
      await transport.post(target, { text: CLEAR_MARKER });
      return;
    }
    const runAs = this.context.access.runAs;
    if (!runAs) throw new Error("This DSUI version cannot run chat requests");
    await runAs(role, () =>
      this.answer({
        transport,
        message,
        target,
        key,
        conversationId: thread,
      }).catch(async (error) => {
        await transport.post(target, {
          text: isRequestError(error)
            ? error.message
            : "I could not answer that. Check the DSUI logs.",
        });
        if (!isRequestError(error)) throw error;
      }),
    );
  }

  private async answer(request: Request) {
    const { transport, message, target, key, conversationId } = request;
    const { context, turns } = this;
    if (conversationId && turns.isRunning(conversationId))
      throw new PluginRequestError(
        "I am still answering the last message in this thread.",
        409,
      );
    // Approval settings and limits belong to the person, not to the bot.
    const requester = `chat:${transport.provider}:${message.userId}`;
    turns.admit(requester, context.config.requestsPerMinute);
    const model = selectModel(context.config);
    // The role may have changed since the thread began. A refusal ends here,
    // before the earlier answers reach the model again.
    const earlier = conversationId ? this.read(conversationId) : undefined;
    for (const id of earlier?.accessedServiceIds ?? [])
      await context.access.require(id, "inspect");
    const around = await this.surroundings(transport, message);
    around.earlier = afterClear(around.earlier);
    const used = (earlier?.messages ?? [])
      .flatMap((item) => item.attachments)
      .reduce((total, { size }) => total + size, 0);
    const { uploads, skipped } = await chatUploads(
      message.files ?? [],
      MAX_CONVERSATION_ATTACHMENT_BYTES - used,
    );
    if (skipped.length)
      await transport.post(target, {
        text: `I could not read:\n${skipped.map((item) => `- ${item}`).join("\n")}`,
      });
    // Nothing left to answer.
    if (!(message.text || uploads.length)) return;
    let conversationLink: string | undefined;
    let messageId: string | undefined;
    // A reply to the answer continues the conversation, whenever it is posted.
    const link = () => {
      if (conversationLink && messageId)
        linkThread(
          context,
          `${transport.provider}:${message.channelId}:${messageId}`,
          conversationLink,
        );
    };
    const reply = new Reply(transport, target, this.streamInterval, (id) => {
      messageId = id;
      link();
    });
    await reply.start();
    try {
      // Nothing may be awaited between reading the conversation and starting.
      const existing = conversationId ? this.read(conversationId) : undefined;
      const conversation: Conversation = existing ?? {
        id: crypto.randomUUID(),
        ownerId: owner(context),
        title: conversationTitle(
          message.text,
          uploads.map(({ name }) => name),
        ),
        source: {
          provider: transport.provider,
          channelId: message.channelId,
          direct: message.direct,
        },
        serviceIds: [],
        accessedServiceIds: [],
        accessedPluginIds: [],
        status: "idle",
        messages: [],
        tools: [],
      };
      // Where tasks started in this answer report; a new thread moves it.
      const origin: ChatOrigin = {
        provider: transport.provider,
        channelId: message.channelId,
        userId: message.userId,
        role: context.config.chat.role,
      };
      const canThread =
        transport.startThread !== undefined &&
        !message.direct &&
        !message.threadId &&
        !message.replyToId &&
        !key.endsWith(`:${OPENED}`);
      turns.start(
        context,
        {
          conversation,
          isNew: !existing,
          ownerId: requester,
          model,
          message: message.text.slice(0, 16_000),
          uploads,
          focusServiceIds: [],
          origin,
          chat: {
            provider: transport.provider,
            channel: message.direct ? undefined : around.channel,
            direct: message.direct,
            ...(canThread && {
              thread: (name: string) =>
                this.openThread(request, reply, origin, conversation.id, name),
            }),
            // What this thread's conversation already holds is not repeated.
            earlier: around.earlier.filter(
              (item) =>
                !existing ||
                (item.author !== "you" &&
                  !existing.messages.some(
                    (held) => held.text !== "" && item.text.includes(held.text),
                  )),
            ),
          },
        },
        {
          onText: (text) => reply.stream(text),
          onWaiting: (tool, waiting) => {
            reply.pause();
            this.ask(
              { transport, userId: message.userId, target },
              waiting,
              tool,
              () => reply.resume(),
            );
          },
          onSettled: (settled) =>
            this.track(this.settle(request, reply, settled)),
        },
      );
      linkThread(context, key, conversation.id);
      // A later thread under this message continues the same conversation.
      linkThread(
        context,
        `${transport.provider}:${message.channelId}:${message.messageId}`,
        conversation.id,
      );
      conversationLink = conversation.id;
      link();
    } catch (error) {
      await reply.finish(
        isRequestError(error)
          ? error.message
          : "I could not answer that. Check the DSUI logs.",
      );
      if (!isRequestError(error)) throw error;
    }
  }

  /**
   * Opens a thread under the question and moves the rest of the answer there,
   * with its approvals, pictures and any task it starts. Once per answer.
   */
  private async openThread(
    { transport, message, target }: Request,
    reply: Reply,
    origin: ChatOrigin,
    conversationId: string,
    name: string,
  ) {
    if (!transport.startThread || target.channelId !== message.channelId)
      throw new Error("This answer cannot move to a thread");
    const threadId = await transport.startThread(
      message.channelId,
      message.messageId,
      name,
    );
    linkThread(
      this.context,
      `${transport.provider}:${threadId}:${OPENED}`,
      conversationId,
    );
    await reply.move({ channelId: threadId });
    target.channelId = threadId;
    delete target.threadId;
    delete target.messageId;
    origin.channelId = threadId;
    return threadId;
  }

  /** An answer without context beats none, so a refusal is only logged. */
  private async surroundings(
    transport: ChatTransport,
    message: IncomingMessage,
  ): Promise<Surroundings> {
    try {
      return await transport.surroundings(message);
    } catch (error) {
      this.context.logger.warn(
        `Could not read recent ${transport.provider} messages`,
        { error: error instanceof Error ? error.message : String(error) },
      );
      return { earlier: [] };
    }
  }

  /** Undefined when the conversation was deleted or belongs to someone else. */
  private read(id: string) {
    try {
      return this.turns.load(this.context, id);
    } catch (error) {
      if (isRequestError(error) && error.status === 404) return;
      throw error;
    }
  }

  private ask(
    { transport, userId, target }: Asker,
    conversation: Conversation,
    tool: Tool,
    resume: () => void,
  ) {
    const input = Object(tool.input) as Record<string, unknown>;
    const title = `${input.actionId ?? tool.name} on ${input.serviceId ?? input.pluginId ?? "DSUI"}`;
    const shown = `Approve **${title}**?\n\`\`\`json\n${JSON.stringify(input.input ?? {}, null, 2)}\n\`\`\``;
    // Nobody approves input they cannot read in full.
    const fits = shown.length <= transport.maxLength - 200;
    const value = (decision: string) =>
      `${decision}|${conversation.id}|${tool.id}`;
    const messageId = transport.post(target, {
      text: fits
        ? shown
        : `**${title}** has input too long to show here, so it can only be declined.`,
      buttons: [
        ...(fits
          ? [
              {
                label: "Approve",
                value: value("once"),
                style: "primary" as const,
              },
            ]
          : []),
        { label: "Decline", value: value("decline"), style: "danger" },
      ],
    });
    this.approvals.set(tool.id, {
      transport,
      requesterId: userId,
      conversationId: conversation.id,
      channelId: target.channelId,
      messageId,
      title,
      resume,
    });
    this.track(messageId);
  }

  private press({ userId, value }: ButtonPress) {
    const task = this.tasks.press({ userId, value });
    if (task) return task.notice;
    const [decision, conversationId, toolId] = value.split("|");
    const approval = toolId ? this.approvals.get(toolId) : undefined;
    if (!approval || approval.conversationId !== conversationId)
      return "This action is no longer waiting for approval.";
    if (approval.requesterId !== userId)
      return "Only the person who asked can answer this.";
    if (decision !== "once" && decision !== "decline") return;
    if (!this.turns.answer(approval.conversationId, toolId ?? "", decision))
      return "This action is no longer waiting for approval.";
    approval.resume();
    this.track(
      this.close(toolId ?? "", decision === "once" ? "Approved" : "Declined"),
    );
  }

  /** Replaces an approval's buttons with what became of it. */
  private async close(toolId: string, outcome: string) {
    const approval = this.approvals.get(toolId);
    if (!approval) return;
    this.approvals.delete(toolId);
    const messageId = await approval.messageId;
    await approval.transport.update(approval.channelId, messageId, {
      text: `${outcome}: **${approval.title}**`,
    });
  }

  /** The answer stands on its own text, so a card that cannot be posted is only logged. */
  private async postCards(
    transport: ChatTransport,
    target: ReplyTarget,
    conversation: Conversation,
  ) {
    const answer = conversation.messages.at(-1);
    if (answer?.role !== "assistant") return;
    const cards = await drawCards(this.context, conversation, answer.id);
    if (!cards.length) return;
    try {
      await transport.postImages(
        target,
        cards.map(({ name, alt, png }) => ({ name, alt, data: png })),
      );
    } catch (error) {
      this.context.logger.warn(
        `Could not post cards to ${transport.provider}`,
        {
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }
  }

  /** Takes the buttons off what was never answered in chat. */
  private async closeApprovals(conversation: Conversation) {
    for (const [toolId, approval] of this.approvals)
      if (approval.conversationId === conversation.id) {
        // It may have been answered in the web app instead.
        const tool = conversation.tools.find((item) => item.id === toolId);
        await this.close(
          toolId,
          tool?.status === "declined" ? "Not approved" : "Approved",
        );
      }
  }

  private async settle(
    { transport, key, target, message }: Request,
    reply: Reply,
    conversation: Conversation,
  ) {
    await this.closeApprovals(conversation);
    const answer = conversation.messages.at(-1)?.text.trim();
    const { chat } = this.context.config;
    const footer = chat.debugUsers.includes(message.userId)
      ? debugFooter({
          provider: transport.provider,
          version: process.env.DSUI_VERSION ?? "unknown",
          model: configuredModels(this.context.config)[0]?.id ?? "unknown",
          tools: conversation.tools,
        })
      : undefined;
    const added = await reply.finish(
      [
        conversation.status === "error"
          ? [answer, conversation.error].filter(Boolean).join("\n\n")
          : answer || "I have no answer for that.",
        footer,
      ]
        .filter(Boolean)
        .join("\n\n"),
    );
    await this.postCards(transport, target, conversation);
    const channelId = conversation.source?.channelId;
    for (const messageId of added)
      linkThread(
        this.context,
        `${transport.provider}:${channelId}:${messageId}`,
        conversation.id,
      );
    // Keeps a rolling DM conversation alive from its last answer.
    if (key.endsWith(":dm") || key.includes(":from:")) {
      save(this.context, conversation);
      linkThread(this.context, key, conversation.id);
    }
  }
}
