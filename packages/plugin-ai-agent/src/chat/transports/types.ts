export type ChatProvider = "slack" | "discord";

export type IncomingFile = {
  name: string;
  mimeType: string;
  size: number;
  load(): Promise<Buffer>;
};

export type IncomingMessage = {
  channelId: string;
  messageId: string;
  /** The thread's first message, where the platform has threads. */
  threadId?: string;
  /** The message this one replies to, where the platform has replies. */
  replyToId?: string;
  userId: string;
  /** Without the mention of the bot. */
  text: string;
  direct: boolean;
  mentioned: boolean;
  files?: IncomingFile[];
  /** Set when whoever delivers the message already read around it. */
  surroundings?: Surroundings;
};

export type EarlierMessage = {
  /** `you` is the bot itself; others are the platform's user ids or bot names. */
  author: string;
  text: string;
};

/** Where a message was sent, and what was said there just before it. */
export type Surroundings = {
  channel?: string;
  earlier: EarlierMessage[];
};

export type ButtonPress = { userId: string; value: string };

export type ChatButton = {
  label: string;
  value: string;
  style: "primary" | "danger";
};

export type OutgoingMessage = {
  /** Markdown, as the agent writes it. */
  text: string;
  buttons?: readonly ChatButton[];
  /** A user who is notified. */
  mention?: string;
};

/** A picture posted under an answer. */
export type ChatImage = {
  name: string;
  /** Read out where the picture is not seen. */
  alt: string;
  data: Buffer;
};

/** Where an answer goes: the thread of, or a reply to, the message asking. */
export type ReplyTarget = {
  channelId: string;
  threadId?: string;
  /** Absent for a message nobody asked for, which starts its own thread. */
  messageId?: string;
};

export type ChatHandlers = {
  onMessage(message: IncomingMessage): void;
  /** Returns a notice only the person who pressed sees, if there is one. */
  onButton(press: ButtonPress): string | undefined;
  /** The bot was just added: the channels to say hello in, best first. */
  onJoined(channelIds: readonly string[]): void;
};

/** One chat platform, reached over a connection that DSUI opens. */
export interface ChatTransport {
  readonly provider: ChatProvider;
  /** The longest text one message holds. */
  readonly maxLength: number;
  start(handlers: ChatHandlers): Promise<void>;
  stop(): Promise<void>;
  surroundings(message: IncomingMessage): Promise<Surroundings>;
  /**
   * Shows the bot as typing for a few seconds. Absent where a platform has no
   * such signal, and a placeholder message stands in for it.
   */
  typing?(channelId: string): Promise<void>;
  /** Returns the new message's id. */
  post(target: ReplyTarget, message: OutgoingMessage): Promise<string>;
  update(
    channelId: string,
    messageId: string,
    message: OutgoingMessage,
  ): Promise<void>;
  /** Posts pictures in the answer's thread, after its text. */
  postImages(target: ReplyTarget, images: readonly ChatImage[]): Promise<void>;
  /**
   * Opens a thread under a message and returns where to post in it. Absent
   * where every answer is in a thread already, as in Slack.
   */
  startThread?(
    channelId: string,
    messageId: string,
    name: string,
  ): Promise<string>;
}
