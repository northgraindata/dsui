import {
  type PluginContext,
  PluginRequestError,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import { isRequestError } from "../agent/errors";
import type { Config } from "../agent/model";
import { modelSecrets } from "../agent/model-config";
import type {
  ButtonPress,
  ChatButton,
  ChatProvider,
  ChatTransport,
  OutgoingMessage,
} from "../chat/transports/types";
import { withPress } from "./press";
import { redactText } from "./redact";

const questionSchema = z.object({
  taskId: z.string().min(1).max(200),
  decisionId: z.string().min(1).max(200),
  planVersion: z.number().int().min(0),
  // Discord holds five buttons in a row, and one of them explains.
  choices: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        label: z.string().min(1).max(80),
      }),
    )
    .min(1)
    .max(4),
  explanation: z.string().max(1_500).optional(),
});

export const progressSchema = z.object({
  provider: z.enum(["slack", "discord"]),
  channelId: z.string().min(1).max(200),
  userId: z.string().min(1).max(200),
  /** One message per key, edited afterwards. */
  key: z.string().min(1).max(300),
  text: z.string().trim().min(1).max(8_000),
  decision: questionSchema.optional(),
});
export type Progress = z.output<typeof progressSchema>;

type Question = z.output<typeof questionSchema>;

type Message = {
  provider: ChatProvider;
  channelId: string;
  userId: string;
  messageId?: string;
  text: string;
  question?: Question;
  /** In the buttons' values; changes with the question, so old ones expire. */
  token?: string;
  editedAt: number;
};

/** Platforms limit edits, and a person cannot read faster anyway. */
const EDIT_INTERVAL_MS = 5_000;
const PREFIX = "task|";
const GONE = "This question is no longer open.";

/** Posts what tasks report to chat and carries answers to questions back. */
export class TaskProgress {
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly answering = new Set<string>();

  constructor(
    private readonly context: PluginContext<Config>,
    /** Refuses a channel the bot may not post in. */
    private readonly reach: (
      provider: ChatProvider,
      channelId: string,
    ) => ChatTransport,
    private readonly track: (work: Promise<unknown>) => void,
    private readonly interval = EDIT_INTERVAL_MS,
  ) {}

  async post(progress: Progress) {
    const { provider, channelId, userId, decision } = progress;
    this.reach(provider, channelId);
    const key = `${provider}:${channelId}:${progress.key}`;
    await this.queue(key, async () => {
      const held = this.read(key);
      const same =
        held?.question && decision && sameQuestion(held.question, decision);
      const message: Message = {
        provider,
        channelId,
        userId,
        messageId: held?.messageId,
        text: redactText(progress.text, modelSecrets(this.context.config)),
        question: decision,
        // An unchanged question keeps its buttons working.
        token: decision && ((same && held.token) || crypto.randomUUID()),
        editedAt: held?.editedAt ?? 0,
      };
      this.write(key, message);
      clearTimeout(this.timers.get(key));
      this.timers.delete(key);
      const wait = message.editedAt + this.interval - Date.now();
      // Questions and their removal cannot wait; only running commentary can.
      if (message.messageId && wait > 0 && !decision && !held?.question) {
        this.timers.set(
          key,
          setTimeout(() => {
            this.timers.delete(key);
            this.track(this.queue(key, () => this.flush(key)));
          }, wait),
        );
        return;
      }
      await this.flush(key);
    });
  }

  /** Undefined when the press is not about a task. */
  press({ userId, value }: ButtonPress): { notice?: string } | undefined {
    if (!value.startsWith(PREFIX)) return;
    const [, token = "", choice = ""] = value.split("|");
    const row = this.byToken(token);
    const question = row?.message.question;
    if (!row || !question) return { notice: GONE };
    const { key, message } = row;
    if (message.userId !== userId)
      return { notice: "Only the person who asked can answer this." };
    if (choice === "explain") return { notice: question.explanation };
    const chosen = question.choices[Number(choice)];
    if (!chosen) return { notice: GONE };
    if (this.answering.has(token))
      return { notice: "Your answer is already being sent." };
    this.answering.add(token);
    this.track(
      this.answer(key, message, question, chosen).finally(() =>
        this.answering.delete(token),
      ),
    );
    return {};
  }

  stop() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  private async answer(
    key: string,
    message: Message,
    question: Question,
    choice: Question["choices"][number],
  ) {
    const { provider, channelId, userId } = message;
    const transport = this.reach(provider, channelId);
    const runAs = this.context.access.runAs;
    if (!runAs) throw new Error("This DSUI version cannot run chat requests");
    try {
      await runAs(this.context.config.chat.role, () =>
        withPress({ provider, channelId, userId }, () =>
          this.context.plugins.executeAction(
            this.context.config.tasks.plugin,
            "answer-from-chat",
            {
              taskId: question.taskId,
              decisionId: question.decisionId,
              planVersion: question.planVersion,
              choice: choice.id,
            },
          ),
        ),
      );
    } catch (error) {
      await transport.post(
        { channelId, messageId: message.messageId },
        {
          text: isRequestError(error)
            ? error.message
            : "I could not send your answer. Open the task in DSUI.",
          mention: userId,
        },
      );
      if (!isRequestError(error)) throw error;
      return;
    }
    await this.queue(key, async () => {
      const held = this.read(key);
      // The task may already have moved the message on to something else.
      if (!held || held.token !== message.token) return;
      this.write(key, {
        ...held,
        // Sent is not the same as acted on; the task reports that itself.
        text: `${held.text}\n\nAnswer sent: ${choice.label}`,
        question: undefined,
        token: undefined,
      });
      await this.flush(key);
    });
  }

  private async flush(key: string) {
    const message = this.read(key);
    if (!message) return;
    const transport = this.reach(message.provider, message.channelId);
    const outgoing: OutgoingMessage = {
      text:
        message.text.length > transport.maxLength
          ? `${message.text.slice(0, transport.maxLength - 1)}…`
          : message.text,
      buttons: buttons(message),
    };
    let { messageId } = message;
    if (messageId)
      try {
        await transport.update(message.channelId, messageId, outgoing);
      } catch (error) {
        if (!isGone(error)) throw error;
        messageId = undefined;
      }
    messageId ??= await transport.post(
      { channelId: message.channelId },
      message.question ? { ...outgoing, mention: message.userId } : outgoing,
    );
    this.write(key, { ...message, messageId, editedAt: Date.now() });
  }

  /** One change to a message at a time. */
  private queue(key: string, work: () => Promise<void>) {
    const next = (this.queues.get(key) ?? Promise.resolve())
      .catch(() => undefined)
      .then(work);
    this.queues.set(key, next);
    const done = () => {
      if (this.queues.get(key) === next) this.queues.delete(key);
    };
    void next.then(done, done);
    return next;
  }

  private database() {
    const db = this.context.storage.openDatabase("conversations");
    db.exec(
      "CREATE TABLE IF NOT EXISTS task_messages (key TEXT PRIMARY KEY, token TEXT, data TEXT NOT NULL);",
    );
    return db;
  }

  private read(key: string): Message | undefined {
    const row = this.database()
      .query<{ data: string }, [string]>(
        "SELECT data FROM task_messages WHERE key=?",
      )
      .get(key);
    return row ? (JSON.parse(row.data) as Message) : undefined;
  }

  private byToken(token: string) {
    if (!token) return;
    const row = this.database()
      .query<{ key: string; data: string }, [string]>(
        "SELECT key, data FROM task_messages WHERE token=?",
      )
      .get(token);
    return row
      ? { key: row.key, message: JSON.parse(row.data) as Message }
      : undefined;
  }

  private write(key: string, message: Message) {
    this.database()
      .query(
        "INSERT INTO task_messages VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET token=excluded.token, data=excluded.data",
      )
      .run(key, message.token ?? null, JSON.stringify(message));
  }
}

const sameQuestion = (a: Question, b: Question) =>
  JSON.stringify(a) === JSON.stringify(b);

function buttons({ question, token }: Message): ChatButton[] {
  if (!question || !token) return [];
  return [
    ...question.choices.map(({ label }, index) => ({
      label,
      value: `${PREFIX}${token}|${index}`,
      style: "primary" as const,
    })),
    ...(question.explanation
      ? [
          {
            label: "Explain the difference",
            value: `${PREFIX}${token}|explain`,
            style: "primary" as const,
          },
        ]
      : []),
  ];
}

/** Someone deleted the message: Discord, Slack or the relay says so. */
function isGone(error: unknown) {
  const { code, status, data } = Object(error) as {
    code?: unknown;
    status?: unknown;
    data?: { error?: unknown };
  };
  return (
    code === 10008 || status === 404 || data?.error === "message_not_found"
  );
}

export function requireChat<T>(value: T | undefined): T {
  if (!value)
    throw new PluginRequestError(
      "Connect Slack or Discord to the AI assistant first",
      409,
    );
  return value;
}
