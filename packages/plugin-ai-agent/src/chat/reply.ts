import { splitMessage } from "./format";
import type { ChatTransport, ReplyTarget } from "./transports/types";

/** Discord drops the typing signal after ten seconds. */
const TYPING_INTERVAL_MS = 8_000;

/**
 * One answer, shown by editing the same message while it is written. Until
 * there is text the bot shows as typing, or posts a placeholder where it cannot.
 */
export class Reply {
  private text = "";
  private timer: ReturnType<typeof setTimeout> | undefined;
  private typing: ReturnType<typeof setInterval> | undefined;
  private sending: Promise<unknown> = Promise.resolve();
  private messageId: string | undefined;
  /** Where the text still to be shown starts, after the answer moved. */
  private offset = 0;

  constructor(
    private readonly transport: ChatTransport,
    private target: ReplyTarget,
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
      const [first = ""] = splitMessage(
        this.text.slice(this.offset),
        this.transport.maxLength,
      );
      if (first.trim()) this.edit(first);
    }, this.interval);
  }

  /**
   * Goes on somewhere else, such as a thread just opened. What was already
   * posted stays where it is; the rest of the answer starts a new message.
   */
  async move(target: ReplyTarget) {
    clearTimeout(this.timer);
    this.timer = undefined;
    await this.sending;
    if (this.messageId !== undefined) {
      // A placeholder with nothing written yet would otherwise stay behind.
      if (!this.text.slice(this.offset).trim())
        await this.transport
          .update(this.target.channelId, this.messageId, {
            text: "Continued in a thread.",
          })
          .catch(() => undefined);
      this.offset = this.text.length;
      this.messageId = undefined;
    }
    this.target = target;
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
    const [first = "", ...rest] = splitMessage(
      text.slice(this.offset).trim() || (this.offset ? "" : text),
      this.transport.maxLength,
    );
    if (first) this.edit(first);
    await this.sending;
    const added: string[] = [];
    for (const part of rest)
      added.push(await this.transport.post(this.target, { text: part }));
    return added;
  }
}
