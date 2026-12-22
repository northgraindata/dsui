import { createHmac } from "node:crypto";
import { z } from "zod";
import type {
  ChatHandlers,
  ChatImage,
  ChatProvider,
  ChatTransport,
  IncomingMessage,
  OutgoingMessage,
  ReplyTarget,
} from "./types";

export type RelayConfig = {
  /** The assistant endpoints of the service that holds the bots. */
  url: string;
  secret: string;
  workspaceId: string;
};

const provider = z.enum(["slack", "discord"]);
const surroundings = z.object({
  channel: z.string().optional(),
  earlier: z.array(z.object({ author: z.string(), text: z.string() })),
});
const event = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("message"),
    id: z.string(),
    provider,
    message: z.object({
      channelId: z.string(),
      messageId: z.string(),
      threadId: z.string().optional(),
      replyToId: z.string().optional(),
      userId: z.string(),
      text: z.string(),
      direct: z.boolean(),
      mentioned: z.boolean(),
      surroundings: surroundings.optional(),
      // The relay holds the bot tokens, so it sends the content itself.
      files: z
        .array(
          z.object({
            name: z.string(),
            mimeType: z.string(),
            data: z.string(),
          }),
        )
        .default([]),
    }),
  }),
  z.object({
    type: z.literal("button"),
    id: z.string(),
    provider,
    channelId: z.string(),
    userId: z.string(),
    value: z.string(),
  }),
]);
const inbox = z.object({ events: z.array(z.unknown()) });
const sent = z.object({ messageId: z.string() });
const opened = z.object({ threadId: z.string() });

const MIN_RETRY_MS = 1_000;
const MAX_RETRY_MS = 60_000;

/** Waits, or returns at once when the transport stops. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
}

/**
 * Reaches Slack and Discord through a relay that holds the bots, such as DSUI
 * Cloud. Every request goes out from DSUI, signed with the shared secret.
 */
export class Relay {
  private readonly handlers = new Map<ChatProvider, ChatHandlers>();
  private readonly stopped = new AbortController();
  private polling: Promise<void> | undefined;

  constructor(
    private readonly config: RelayConfig,
    private readonly request: typeof fetch = fetch,
  ) {}

  private async call(
    path: "inbox" | "send" | "typing" | "images" | "thread",
    payload: unknown,
    signal?: AbortSignal,
  ) {
    const url = new URL(`${this.config.url.replace(/\/+$/, "")}/${path}`);
    const body = JSON.stringify(payload);
    const timestamp = String(Date.now());
    const signature = createHmac("sha256", this.config.secret)
      .update(`${timestamp}\nPOST\n${url.pathname}\n${body}`)
      .digest("hex");
    const response = await this.request(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-dsui-workspace": this.config.workspaceId,
        "x-dsui-timestamp": timestamp,
        "x-dsui-signature": signature,
      },
      body,
      redirect: "error",
      signal: signal ?? AbortSignal.timeout(15_000),
    });
    if (!response.ok)
      throw new Error(`The chat relay answered ${response.status}`);
    return (await response.json()) as unknown;
  }

  /** One transport per platform; they share one inbox. */
  transport(name: ChatProvider): ChatTransport {
    return {
      provider: name,
      maxLength: name === "slack" ? 2_900 : 2_000,
      start: async (handlers) => {
        this.handlers.set(name, handlers);
        // Fails here when the relay refuses this instance.
        await this.call("inbox", { probe: true, ack: [] }).catch((error) => {
          this.handlers.delete(name);
          throw error;
        });
        this.polling ??= this.poll();
      },
      stop: async () => {
        this.stopped.abort();
        await this.polling;
      },
      post: async (target: ReplyTarget, message: OutgoingMessage) =>
        sent.parse(await this.call("send", { provider: name, target, message }))
          .messageId,
      // The relay posts them with its bot; one that cannot is told by its answer.
      postImages: async (target: ReplyTarget, images: readonly ChatImage[]) => {
        if (!images.length) return;
        await this.call("images", {
          provider: name,
          target,
          images: images.map(({ name: file, alt, data }) => ({
            name: file,
            alt,
            data: data.toString("base64"),
          })),
        });
      },
      update: async (channelId, messageId, message) => {
        await this.call("send", {
          provider: name,
          target: { channelId },
          messageId,
          message,
        });
      },
      surroundings: async (message: IncomingMessage) =>
        message.surroundings ?? { earlier: [] },
      // Slack gives bots no typing signal, and answers there in threads anyway.
      ...(name === "discord" && {
        typing: async (channelId: string) => {
          await this.call("typing", { provider: name, channelId });
        },
        startThread: async (
          channelId: string,
          messageId: string,
          title: string,
        ) =>
          opened.parse(
            await this.call("thread", {
              provider: name,
              channelId,
              messageId,
              name: title,
            }),
          ).threadId,
      }),
    };
  }

  private deliver(raw: unknown) {
    const parsed = event.safeParse(raw);
    // A newer relay may send kinds this version does not know.
    if (!parsed.success) return;
    const { data } = parsed;
    const handlers = this.handlers.get(data.provider);
    if (data.type === "message") {
      handlers?.onMessage({
        ...data.message,
        files: data.message.files.map(({ name, mimeType, data: encoded }) => {
          const content = Buffer.from(encoded, "base64");
          return {
            name,
            mimeType,
            size: content.length,
            load: async () => content,
          };
        }),
      });
      return;
    }
    const notice = handlers?.onButton({
      userId: data.userId,
      value: data.value,
    });
    // Naming a person makes the message visible only to them.
    if (notice)
      void this.call("send", {
        provider: data.provider,
        target: { channelId: data.channelId },
        userId: data.userId,
        eventId: data.id,
        message: { text: notice },
      }).catch(() => undefined);
  }

  /** The relay holds each request open until something arrives. */
  private async poll() {
    const { signal } = this.stopped;
    let ack: string[] = [];
    let retry = MIN_RETRY_MS;
    while (!signal.aborted) {
      try {
        const { events } = inbox.parse(
          await this.call(
            "inbox",
            { ack },
            AbortSignal.any([signal, AbortSignal.timeout(40_000)]),
          ),
        );
        ack = [];
        for (const item of events) {
          const id = z.object({ id: z.string() }).safeParse(item);
          if (id.success) ack.push(id.data.id);
          this.deliver(item);
        }
        retry = MIN_RETRY_MS;
      } catch {
        if (signal.aborted) return;
        await pause(retry, signal);
        retry = Math.min(retry * 2, MAX_RETRY_MS);
      }
    }
  }
}
