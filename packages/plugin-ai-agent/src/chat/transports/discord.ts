import { REST } from "@discordjs/rest";
import { WebSocketManager, WebSocketShardEvents } from "@discordjs/ws";
import {
  type APIMessage,
  ButtonStyle,
  ComponentType,
  GatewayDispatchEvents,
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

function body({ text, buttons }: OutgoingMessage) {
  return {
    content: discordText(text),
    allowed_mentions: { parse: [], replied_user: false },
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
    this.gateway.on(WebSocketShardEvents.Dispatch, (payload) => {
      if (payload.t === GatewayDispatchEvents.MessageCreate) {
        const message = discordMessage(payload.d, me.id);
        if (message) handlers.onMessage(message);
        return;
      }
      if (payload.t !== GatewayDispatchEvents.InteractionCreate) return;
      const interaction = payload.d;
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
    });
    // The gateway reconnects on its own; an unheard error would end the process.
    this.gateway.on(WebSocketShardEvents.Error, () => undefined);
    await this.gateway.connect();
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
          message_reference: {
            message_id: target.messageId,
            fail_if_not_exists: false,
          },
        },
      },
    )) as { id: string };
    return sent.id;
  }

  async update(channelId: string, messageId: string, message: OutgoingMessage) {
    await this.rest.patch(Routes.channelMessage(channelId, messageId), {
      body: body(message),
    });
  }
}
