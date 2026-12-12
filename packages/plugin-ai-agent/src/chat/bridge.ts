import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import { isRequestError } from "../agent/errors";
import type { Config, Conversation } from "../agent/model";
import { selectModel } from "../agent/model-config";
import type { TurnRunner } from "../agent/turn";
import { MAX_CONVERSATION_ATTACHMENT_BYTES } from "../attachments/attachments";
import { owner, save } from "../storage/database";
import { findThread, linkThread } from "../storage/threads";
import { approvalText, approvalTitle } from "./approval-text";
import { chatUploads } from "./files";
import { splitMessage } from "./format";
import { conversationTitle } from "./title";
import type {
  ButtonPress,
  ChatProvider,
  ChatTransport,
  IncomingMessage,
  ReplyTarget,
  Surroundings,
} from "./transports/types";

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
  title: Promise<string>;
  /** Shows the bot at work again once the person has decided. */
  resume: () => void;
};

const STREAM_INTERVAL_MS = 1_500;
/** Discord drops the typing signal after ten seconds. */
const TYPING_INTERVAL_MS = 8_000;
/** Platforms without threads keep one conversation per DM until it goes quiet. */
const DIRECT_IDLE_MS = 30 * 60_000;

/**
 * One answer, shown by editing the same message while it is written. Until
 * there is text the bot shows as typing, or posts a placeholder where it cannot.
 */
class Reply {
  private text = "";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private typing: ReturnType<typeof setInterval> | undefined;
  private sending: Promise<unknown> = Promise.resolve();
  private messageId: string | undefined;

  constructor(
    private readonly transport: ChatTransport,
    private readonly target: ReplyTarget,
    private readonly interval: number,
    private readonly posted: (messageId: string) => void,
  ) {}

  async start() {
    if (this.transport.typing) this.resume();
    else await this.send("Thinking…");
  }

  resume() {
    if (!this.transport.typing || this.typing !== undefined) return;
    const signal = () =>
      void this.transport
        .typing?.(this.target.channelId)
        .catch(() => undefined);
    signal();
    this.typing = setInterval(signal, TYPING_INTERVAL_MS);
  }

  /** While a person decides, the bot is not writing anything. */
  pause() {
    clearInterval(this.typing);
    this.typing = undefined;
  }

  stream(text: string) {
    this.resume();
    this.text = text;
    if (this.timer !== undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const [first = ""] = splitMessage(this.text, this.transport.maxLength);
      if (first) this.edit(first);
    }, this.interval);
  }

  private async send(text: string) {
    if (this.messageId !== undefined) {
      await this.transport.update(this.target.channelId, this.messageId, {
        text,
      });
      return;
    }
    this.messageId = await this.transport.post(this.target, { text });
    this.posted(this.messageId);
  }

  private edit(text: string) {
    this.sending = this.sending
      .then(() => this.send(text))
      .catch(() => undefined);
  }

  /** Returns the ids of the messages added for a long answer. */
  async finish(text: string) {
    clearTimeout(this.timer);
    this.pause();
    const [first = "", ...rest] = splitMessage(text, this.transport.maxLength);
    this.edit(first);
    await this.sending;
    const added: string[] = [];
    for (const part of rest)
      added.push(await this.transport.post(this.target, { text: part }));
    return added;
  }
}

/** Answers chat messages with agent turns, one conversation per thread. */
export class ChatBridge {
  private readonly seen = new Set<string>();
  private readonly approvals = new Map<string, Approval>();
  private readonly statuses = new Map<ChatProvider, ChatStatus>();
  private readonly handling = new Set<Promise<unknown>>();

  constructor(
    private readonly turns: TurnRunner,
    private readonly context: PluginContext<Config>,
    private readonly transports: readonly ChatTransport[],
    private readonly streamInterval = STREAM_INTERVAL_MS,
  ) {}

  /** Connects in the background: a bad token must not hold up the host. */
  start() {
    for (const transport of this.transports) {
      const connect = transport
        .start({
          onMessage: (message) => this.track(this.receive(transport, message)),
          onButton: (press) => this.press(press),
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

  /** Resolves once everything received so far is handled. */
  async idle() {
    while (this.handling.size) await Promise.all(this.handling);
  }

  async stop() {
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
    const root =
      message.threadId ??
      message.replyToId ??
      (message.direct ? "dm" : message.messageId);
    const key = `${transport.provider}:${message.channelId}:${root}`;
    const thread = findThread(
      this.context,
      key,
      root === "dm" ? DIRECT_IDLE_MS : undefined,
    );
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
          chat: {
            provider: transport.provider,
            channel: message.direct ? undefined : around.channel,
            direct: message.direct,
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
            this.ask(request, waiting, tool, () => reply.resume());
          },
          onSettled: (settled) =>
            this.track(this.settle(transport, key, reply, settled)),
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
    { transport, message, target }: Request,
    conversation: Conversation,
    tool: Tool,
    resume: () => void,
  ) {
    const value = (decision: string) =>
      `${decision}|${conversation.id}|${tool.id}`;
    const asked = this.where(tool).then((where) => {
      // Room is left for the buttons and the platform's own markup.
      const { text, approvable } = approvalText(
        tool,
        where,
        transport.maxLength - 200,
      );
      const messageId = transport.post(target, {
        text,
        buttons: [
          ...(approvable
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
      return { messageId, title: approvalTitle(tool, where) };
    });
    const messageId = asked.then((item) => item.messageId);
    this.approvals.set(tool.id, {
      transport,
      requesterId: message.userId,
      conversationId: conversation.id,
      channelId: target.channelId,
      messageId,
      title: asked.then((item) => item.title),
      resume,
    });
    this.track(messageId);
  }

  /** The name of the service or plugin an action belongs to. */
  private async where(tool: Tool) {
    const input = Object(tool.input) as Record<string, unknown>;
    try {
      if (typeof input.serviceId === "string")
        return (await this.context.services.get(input.serviceId))?.name;
      if (typeof input.pluginId === "string")
        return (await this.context.plugins.get(input.pluginId))?.name;
    } catch {
      // A name is a courtesy; the question is still asked without it.
    }
    return undefined;
  }

  private press({ userId, value }: ButtonPress) {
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
      text: `${outcome}: **${await approval.title}**`,
    });
  }

  private async settle(
    transport: ChatTransport,
    key: string,
    reply: Reply,
    conversation: Conversation,
  ) {
    for (const [toolId, approval] of this.approvals)
      if (approval.conversationId === conversation.id) {
        // It may have been answered in the web app instead.
        const tool = conversation.tools.find((item) => item.id === toolId);
        await this.close(
          toolId,
          tool?.status === "declined" ? "Not approved" : "Approved",
        );
      }
    const answer = conversation.messages.at(-1)?.text.trim();
    const added = await reply.finish(
      conversation.status === "error"
        ? [answer, conversation.error].filter(Boolean).join("\n\n")
        : answer || "I have no answer for that.",
    );
    const channelId = conversation.source?.channelId;
    for (const messageId of added)
      linkThread(
        this.context,
        `${transport.provider}:${channelId}:${messageId}`,
        conversation.id,
      );
    // Keeps a rolling DM conversation alive from its last answer.
    if (key.endsWith(":dm")) {
      save(this.context, conversation);
      linkThread(this.context, key, conversation.id);
    }
  }
}
