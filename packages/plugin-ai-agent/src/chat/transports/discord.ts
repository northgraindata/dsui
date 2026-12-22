import { REST } from "@discordjs/rest";
import { WebSocketManager, WebSocketShardEvents } from "@discordjs/ws";
import {
  type APIInteraction,
  type APIMessage,
  ButtonStyle,
  ChannelType,
  ComponentType,
  GatewayDispatchEvents,
  type GatewayDispatchPayload,
  GatewayIntentBits,
  type GatewayMessageCreateDispatchData,
  InteractionResponseType,
  InteractionType,
  MessageFlags,
  Routes,
} from "discord-api-types/v10";
import { discordText } from "../format";
import type {
  ChatHandlers,
  ChatImage,
  ChatTransport,
  EarlierMessage,
  IncomingMessage,
  OutgoingMessage,
  ReplyTarget,
} from "./types";

/** A person's message, or nothing for bots and webhooks. */
export function discordMessage(
  data: GatewayMessageCreateDispatchData,
  botUserId: string,
): IncomingMessage | undefined {
  if (data.author.bot || data.webhook_id) return;
  return {
    channelId: data.channel_id,
    messageId: data.id,
    replyToId: data.message_reference?.message_id,
    userId: data.author.id,
    text: data.content.replace(new RegExp(`<@!?${botUserId}>`, "g"), "").trim(),
    direct: !data.guild_id,
    mentioned: data.mentions.some((user) => user.id === botUserId),
    files: data.attachments.map(({ filename, content_type, size, url }) => ({
      name: filename,
      mimeType: content_type?.split(";")[0] ?? "",
      size,
      load: async () => {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) throw new Error("Discord refused the file");
        return Buffer.from(await response.arrayBuffer());
      },
    })),
  };
}

/**
 * Discord leaves other people's text empty unless the app has the Message
 * Content intent, so those messages are dropped.
 */
export function discordEarlier(
  data: Pick<APIMessage, "author" | "content" | "embeds">,
  botUserId: string,
): EarlierMessage | undefined {
  const text = [
    data.content,
    // Alerts posted by webhooks keep their content in embeds.
    ...data.embeds.flatMap((embed) => [
      embed.title,
      embed.description,
      ...(embed.fields ?? []).map((field) => `${field.name}: ${field.value}`),
    ]),
  ]
    .filter(Boolean)
    .join("\n");
  if (!text) return;
  return {
    author: data.author.id === botUserId ? "you" : data.author.username,
    text,
  };
}

/** A reply to the question, where there was one. */
const reference = ({ messageId }: ReplyTarget) =>
  messageId
    ? {
        message_reference: {
          message_id: messageId,
          fail_if_not_exists: false,
        },
      }
    : {};

function body({ text, buttons, mention }: OutgoingMessage) {
  return {
    content: mention ? `<@${mention}> ${discordText(text)}` : discordText(text),
    allowed_mentions: {
      parse: [],
      replied_user: false,
      ...(mention ? { users: [mention] } : {}),
    },
    components: buttons?.length
      ? [
          {
            type: ComponentType.ActionRow,
            components: buttons.map((button) => ({
              type: ComponentType.Button,
              style:
                button.style === "primary"
                  ? ButtonStyle.Primary
                  : ButtonStyle.Danger,
              label: button.label,
              custom_id: button.value,
            })),
          },
        ]
      : [],
  };
}

/**
 * Discord over its gateway. Only unprivileged intents: Discord sends the text
 * of messages that mention the bot, reply to it or reach it directly.
 */
export class DiscordTransport implements ChatTransport {
  readonly provider = "discord" as const;
  readonly maxLength = 2_000;
  private readonly rest: REST;
  private readonly gateway: WebSocketManager;
  private botUserId = "";

  constructor({ botToken }: { botToken: string }) {
    this.rest = new REST().setToken(botToken);
    this.gateway = new WebSocketManager({
      token: botToken,
      rest: this.rest,
      intents:
        GatewayIntentBits.Guilds |
        GatewayIntentBits.GuildMessages |
        GatewayIntentBits.DirectMessages,
    });
  }

  async start(handlers: ChatHandlers) {
    const me = (await this.rest.get(Routes.user())) as { id: string };
    this.botUserId = me.id;
    // Servers the bot was already in; Discord replays each one on connecting.
    const known = new Set<string>();
    this.gateway.on(WebSocketShardEvents.Dispatch, (payload) => {
      const joined = joinedServer(payload, known);
      if (joined.length) return handlers.onJoined(joined);
      if (payload.t === GatewayDispatchEvents.MessageCreate) {
        const message = discordMessage(payload.d, me.id);
        if (message) handlers.onMessage(message);
        return;
      }
      if (payload.t === GatewayDispatchEvents.InteractionCreate)
        this.pressed(payload.d, handlers);
    });
    // The gateway reconnects on its own; an unheard error would end the process.
    this.gateway.on(WebSocketShardEvents.Error, () => undefined);
    await this.gateway.connect();
  }

  private pressed(interaction: APIInteraction, handlers: ChatHandlers) {
    if (interaction.type !== InteractionType.MessageComponent) return;
    const userId = (interaction.member?.user ?? interaction.user)?.id;
    if (!userId) return;
    const notice = handlers.onButton({
      userId,
      value: interaction.data.custom_id,
    });
    void this.rest
      .post(Routes.interactionCallback(interaction.id, interaction.token), {
        auth: false,
        body: notice
          ? {
              type: InteractionResponseType.ChannelMessageWithSource,
              data: { content: notice, flags: MessageFlags.Ephemeral },
            }
          : { type: InteractionResponseType.DeferredMessageUpdate },
      })
      .catch(() => undefined);
  }

  async stop() {
    await this.gateway.destroy();
  }

  async surroundings({ channelId, messageId }: IncomingMessage) {
    const channel = (await this.rest
      .get(Routes.channel(channelId))
      .catch(() => undefined)) as { name?: string | null } | undefined;
    const found = (await this.rest.get(Routes.channelMessages(channelId), {
      query: new URLSearchParams({ before: messageId, limit: "10" }),
    })) as APIMessage[];
    return {
      channel: channel?.name ?? undefined,
      earlier: found
        .reverse()
        .flatMap((item) => discordEarlier(item, this.botUserId) ?? []),
    };
  }

  async typing(channelId: string) {
    await this.rest.post(Routes.channelTyping(channelId));
  }

  async post(target: ReplyTarget, message: OutgoingMessage) {
    const sent = (await this.rest.post(
      Routes.channelMessages(target.channelId),
      {
        body: {
          ...body(message),
          ...reference(target),
        },
      },
    )) as { id: string };
    return sent.id;
  }

  /** One message with every picture, as a reply to the question. */
  async postImages(target: ReplyTarget, images: readonly ChatImage[]) {
    if (!images.length) return;
    await this.rest.post(Routes.channelMessages(target.channelId), {
      body: {
        allowed_mentions: { parse: [], replied_user: false },
        ...reference(target),
        attachments: images.map((image, id) => ({
          id,
          filename: image.name,
          description: image.alt.slice(0, 1_024),
        })),
      },
      files: images.map((image) => ({
        name: image.name,
        data: image.data,
        contentType: "image/png",
      })),
    });
  }

  async update(channelId: string, messageId: string, message: OutgoingMessage) {
    await this.rest.patch(Routes.channelMessage(channelId, messageId), {
      body: body(message),
    });
  }

  /** A thread is a channel of its own in Discord. */
  async startThread(channelId: string, messageId: string, name: string) {
    const thread = (await this.rest.post(Routes.threads(channelId, messageId), {
      body: { name: threadName(name), auto_archive_duration: 1_440 },
    })) as { id: string };
    return thread.id;
  }
}

/** Discord takes 1 to 100 characters. */
export const threadName = (name: string) =>
  name.replace(/\s+/g, " ").trim().slice(0, 100) || "DSUI";

/** A guild joined longer ago than this is not news. */
const JUST_JOINED_MS = 5 * 60_000;

/** Where to say hello in a server: its system channel, then its text channels. */
export function greetingChannels(
  guild: {
    joined_at?: string;
    system_channel_id?: string | null;
    channels?: readonly { id: string; type: number; position?: number }[];
  },
  now: number,
) {
  if (!(guild.joined_at && now - Date.parse(guild.joined_at) < JUST_JOINED_MS))
    return [];
  const text = (guild.channels ?? [])
    .filter((channel) => channel.type === ChannelType.GuildText)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((channel) => channel.id);
  return [...new Set([guild.system_channel_id, ...text])].filter(
    (id): id is string => Boolean(id),
  );
}

/** The channels of a server this event shows the bot was just added to. */
function joinedServer(payload: GatewayDispatchPayload, known: Set<string>) {
  if (payload.t === GatewayDispatchEvents.Ready)
    for (const guild of payload.d.guilds) known.add(guild.id);
  if (payload.t !== GatewayDispatchEvents.GuildCreate) return [];
  if (known.has(payload.d.id)) return [];
  known.add(payload.d.id);
  return greetingChannels(payload.d, Date.now());
}
