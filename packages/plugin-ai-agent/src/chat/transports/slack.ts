import { SocketModeClient } from "@slack/socket-mode";
import { WebClient } from "@slack/web-api";
import { z } from "zod";
import { slackText } from "../format";
import type {
  ChatHandlers,
  ChatImage,
  ChatTransport,
  EarlierMessage,
  IncomingMessage,
  OutgoingMessage,
  ReplyTarget,
} from "./types";

const messageEvent = z.object({
  type: z.literal("message"),
  subtype: z.string().optional(),
  bot_id: z.string().optional(),
  channel: z.string(),
  channel_type: z.string().optional(),
  user: z.string(),
  text: z.string().default(""),
  ts: z.string(),
  thread_ts: z.string().optional(),
  files: z
    .array(
      z.object({
        name: z.string().default("file"),
        mimetype: z.string().default(""),
        size: z.number().default(0),
        url_private_download: z.string().optional(),
      }),
    )
    .default([]),
});
const joinPayload = z.object({
  type: z.literal("member_joined_channel"),
  channel: z.string(),
  user: z.string(),
});

/** The channel the bot itself was just invited to. */
export function joinedChannel(event: unknown, botUserId: string) {
  const joined = joinPayload.safeParse(event);
  if (joined.success && joined.data.user === botUserId)
    return joined.data.channel;
}

const buttonPayload = z.object({
  type: z.literal("block_actions"),
  user: z.object({ id: z.string() }),
  channel: z.object({ id: z.string() }),
  message: z.object({ thread_ts: z.string().optional() }).optional(),
  actions: z.array(z.object({ value: z.string() })).min(1),
});

/** Only Slack's own file addresses get the bot token. */
async function slackFile(url: string, token: string) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" || hostname !== "files.slack.com")
    throw new Error("Unexpected file address");
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(30_000),
  });
  // Without the files:read scope Slack answers with its sign-in page.
  if (
    !response.ok ||
    response.headers.get("content-type")?.startsWith("text/html")
  )
    throw new Error("Slack refused the file");
  return Buffer.from(await response.arrayBuffer());
}

/**
 * A person's message, or nothing for edits, joins and other bots. Mentions are
 * read from `message` events, which always carry the files.
 */
export function slackMessage(
  event: unknown,
  botUserId: string,
  botToken: string,
): IncomingMessage | undefined {
  const parsed = messageEvent.safeParse(event);
  if (!parsed.success) return;
  const { data } = parsed;
  if (data.bot_id || data.user === botUserId) return;
  if (data.subtype && data.subtype !== "file_share") return;
  const mention = `<@${botUserId}>`;
  return {
    channelId: data.channel,
    messageId: data.ts,
    threadId: data.thread_ts,
    userId: data.user,
    text: data.text.replaceAll(mention, "").trim(),
    direct: data.channel_type === "im",
    mentioned: data.text.includes(mention),
    files: data.files.flatMap(({ name, mimetype, size, ...file }) => {
      const url = file.url_private_download;
      return url
        ? [
            {
              name,
              mimeType: mimetype,
              size,
              load: () => slackFile(url, botToken),
            },
          ]
        : [];
    }),
  };
}

const earlierMessage = z.object({
  user: z.string().optional(),
  username: z.string().optional(),
  text: z.string().default(""),
  /** Where alerts posted by other apps often keep their content. */
  attachments: z
    .array(
      z.object({
        fallback: z.string().optional(),
        text: z.string().optional(),
      }),
    )
    .default([]),
});

export function slackEarlier(
  message: unknown,
  botUserId: string,
): EarlierMessage | undefined {
  const parsed = earlierMessage.safeParse(message);
  if (!parsed.success) return;
  const { user, username, attachments } = parsed.data;
  const text = [
    parsed.data.text,
    ...attachments.map((item) => item.text ?? item.fallback),
  ]
    .filter(Boolean)
    .join("\n");
  if (!text) return;
  return {
    author: user === botUserId ? "you" : (user ?? username ?? "an app"),
    text,
  };
}

function blocks({ text, buttons }: OutgoingMessage) {
  if (!buttons?.length) return [];
  return [
    { type: "section" as const, text: { type: "mrkdwn" as const, text } },
    {
      type: "actions" as const,
      elements: buttons.map((button, index) => ({
        type: "button" as const,
        action_id: `dsui_${index}`,
        style: button.style,
        value: button.value,
        text: { type: "plain_text" as const, text: button.label },
      })),
    },
  ];
}

/** Slack over Socket Mode, so DSUI needs no public address. */
export class SlackTransport implements ChatTransport {
  readonly provider = "slack" as const;
  readonly maxLength = 2_900;
  private readonly socket: SocketModeClient;
  private readonly web: WebClient;
  private botUserId = "";
  private readonly botToken: string;

  constructor({ botToken, appToken }: { botToken: string; appToken: string }) {
    this.botToken = botToken;
    this.web = new WebClient(botToken);
    this.socket = new SocketModeClient({ appToken });
  }

  async start(handlers: ChatHandlers) {
    const botUserId = (await this.web.auth.test()).user_id;
    if (!botUserId) throw new Error("Slack did not identify the bot");
    this.botUserId = botUserId;
    this.socket.on(
      "slack_event",
      async (event: {
        ack: () => Promise<void>;
        type: string;
        body: { event?: unknown };
      }) => {
        await event.ack();
        if (event.type === "events_api") {
          const joined = joinedChannel(event.body.event, botUserId);
          if (joined) handlers.onJoined([joined]);
          const message = slackMessage(
            event.body.event,
            botUserId,
            this.botToken,
          );
          if (message) handlers.onMessage(message);
          return;
        }
        const press = buttonPayload.safeParse(event.body);
        if (!press.success) return;
        const { user, channel, actions, message } = press.data;
        const notice = handlers.onButton({
          userId: user.id,
          value: actions[0]?.value ?? "",
        });
        if (notice)
          await this.web.chat
            .postEphemeral({
              channel: channel.id,
              user: user.id,
              thread_ts: message?.thread_ts,
              text: notice,
            })
            .catch(() => undefined);
      },
    );
    await this.socket.start();
  }

  async stop() {
    await this.socket.disconnect();
  }

  async surroundings({ channelId, messageId, threadId }: IncomingMessage) {
    const info = await this.web.conversations
      .info({ channel: channelId })
      .catch(() => undefined);
    // Replies come oldest first, channel history newest first.
    const found = threadId
      ? (
          await this.web.conversations.replies({
            channel: channelId,
            ts: threadId,
            latest: messageId,
            limit: 200,
          })
        ).messages
      : (
          await this.web.conversations.history({
            channel: channelId,
            latest: messageId,
            limit: 10,
          })
        ).messages?.reverse();
    return {
      channel: info?.channel?.name,
      earlier: (found ?? [])
        .filter((item) => item.ts !== messageId)
        .flatMap((item) => slackEarlier(item, this.botUserId) ?? [])
        .slice(-10),
    };
  }

  async post(target: ReplyTarget, message: OutgoingMessage) {
    const said = slackText(message.text);
    const text = message.mention ? `<@${message.mention}> ${said}` : said;
    const sent = await this.web.chat.postMessage({
      channel: target.channelId,
      thread_ts: target.threadId ?? target.messageId,
      text,
      ...(message.buttons ? { blocks: blocks({ ...message, text }) } : {}),
      unfurl_links: false,
    });
    if (!sent.ts) throw new Error("Slack did not confirm the message");
    return sent.ts;
  }

  /** Needs the files:write scope. */
  async postImages(target: ReplyTarget, images: readonly ChatImage[]) {
    const thread = target.threadId ?? target.messageId;
    for (const image of images) {
      const file = {
        channel_id: target.channelId,
        file: image.data,
        filename: image.name,
        title: image.alt.slice(0, 250),
        alt_text: image.alt.slice(0, 1_000),
      };
      // The upload types want a thread either given or left out, not undefined.
      await this.web.files.uploadV2(
        thread ? { ...file, thread_ts: thread } : file,
      );
    }
  }

  async update(channelId: string, ts: string, message: OutgoingMessage) {
    const text = slackText(message.text);
    await this.web.chat.update({
      channel: channelId,
      ts,
      text,
      // An empty list removes the buttons of an answered approval.
      blocks: blocks({ ...message, text }),
    });
  }
}
