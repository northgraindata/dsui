import {
  type PluginContext,
  PluginRequestError,
} from "@northgraindata/dsui-plugin-sdk";
import type { Config, Conversation } from "../agent/model";
import { selectModel } from "../agent/model-config";
import type { TurnRequest, TurnRunner } from "../agent/turn";
import { owner } from "../storage/database";
import { linkThread } from "../storage/threads";
import { splitMessage } from "./format";
import { readAnswer, type Task, type TaskOutcome, type Update } from "./task";
import type {
  ChatProvider,
  ChatTransport,
  ReplyTarget,
} from "./transports/types";

/** Who may decide on an action, and where they are asked. */
export type Asker = {
  transport: ChatTransport;
  userId: string;
  target: ReplyTarget;
};

/** What a task borrows from the bot. */
export type TaskHost = {
  context: PluginContext<Config>;
  turns: TurnRunner;
  transports: readonly ChatTransport[];
  ask(
    asker: Asker,
    waiting: Conversation,
    tool: Conversation["tools"][number],
  ): void;
  closeApprovals(conversation: Conversation): Promise<void>;
  postCards(
    transport: ChatTransport,
    target: ReplyTarget,
    conversation: Conversation,
  ): Promise<void>;
};

/** A task reads logs, runs checks and waits for builds. */
const TASK_LIMITS = { timeoutSeconds: 1_200, maxToolCalls: 60 };

/** One turn with no message behind it, run to its end. */
async function turn(host: TaskHost, asker: Asker, task: Task) {
  const context: PluginContext<Config> = {
    ...host.context,
    config: { ...host.context.config, ...TASK_LIMITS },
  };
  const request: TurnRequest = {
    conversation: {
      id: crypto.randomUUID(),
      ownerId: owner(context),
      title: task.title,
      source: {
        provider: task.provider,
        channelId: task.channelId,
        direct: false,
      },
      serviceIds: [],
      accessedServiceIds: [],
      accessedPluginIds: [],
      status: "idle",
      messages: [],
      tools: [],
    },
    isNew: false,
    ownerId: `task:${task.ref}`,
    model: selectModel(context.config),
    message: task.prompt,
    uploads: [],
    focusServiceIds: [],
    chat: { provider: task.provider, direct: false, earlier: [] },
    origin: {
      provider: task.provider,
      channelId: task.channelId,
      userId: task.userId,
      role: context.config.chat.role,
      ref: task.ref,
    },
    approved: new Set(task.approved),
  };
  host.turns.admit(request.ownerId, context.config.requestsPerMinute);
  const settled = await new Promise<Conversation>((resolve) =>
    host.turns.start(context, request, {
      onWaiting: (tool, waiting) => host.ask(asker, waiting, tool),
      onSettled: resolve,
    }),
  );
  await host.closeApprovals(settled);
  return settled;
}

async function report(
  host: TaskHost,
  task: Task,
): Promise<{ outcome: TaskOutcome; text: string }> {
  const transport = reach(host, task.provider, task.channelId);
  const asker: Asker = {
    transport,
    userId: task.userId,
    target: { channelId: task.channelId },
  };
  const settled = await turn(host, asker, task);
  const text = settled.messages.at(-1)?.text ?? "";
  if (settled.status === "error")
    return { outcome: "failed", text: settled.error ?? text };
  const answer = readAnswer(text);
  if (answer.outcome === "quiet") return answer;
  const posted = await postText(transport, asker.target, {
    text: `**${task.title}**\n${answer.text || "I have no answer for that."}`,
    mention: answer.outcome === "attention" ? task.userId : undefined,
  });
  await host.postCards(
    transport,
    { ...asker.target, messageId: posted[0] },
    settled,
  );
  // A reply to the report continues the conversation.
  for (const messageId of posted)
    linkThread(
      host.context,
      `${task.provider}:${task.channelId}:${messageId}`,
      settled.id,
    );
  return answer;
}

/** It acts with the bot's role, whoever calls. */
export async function runTask(host: TaskHost, task: Task) {
  const runAs = host.context.access.runAs;
  if (!runAs) throw new Error("This DSUI version cannot run chat requests");
  return runAs(host.context.config.chat.role, () => report(host, task));
}

export async function postUpdate(host: TaskHost, update: Update) {
  await postText(
    reach(host, update.provider, update.channelId),
    { channelId: update.channelId },
    {
      text: update.text,
      mention: update.mention ? update.userId : undefined,
    },
  );
}

export function reach(
  host: TaskHost,
  provider: ChatProvider,
  channelId: string,
) {
  const transport = host.transports.find((item) => item.provider === provider);
  if (!transport)
    throw new PluginRequestError(`${provider} is not connected`, 409);
  const { allowedChannels } = host.context.config.chat;
  if (allowedChannels.length && !allowedChannels.includes(channelId))
    throw new PluginRequestError("The bot may not post in this channel", 403);
  return transport;
}

async function postText(
  transport: ChatTransport,
  target: ReplyTarget,
  { text, mention }: { text: string; mention: string | undefined },
) {
  const ids: string[] = [];
  for (const [index, part] of splitMessage(text, transport.maxLength).entries())
    ids.push(
      await transport.post(
        // Later parts stay in the first one's thread.
        { ...target, messageId: ids[0] ?? target.messageId },
        { text: part, ...(mention && !index ? { mention } : {}) },
      ),
    );
  return ids;
}
