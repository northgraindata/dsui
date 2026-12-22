import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { AgentRuntime } from "../agent/agent";
import { type Config, configSchema } from "../agent/model";
import { TurnRunner } from "../agent/turn";
import { exampleCards } from "../cards/examples";
import { ChatBridge } from "./bridge";
import { slackText, splitMessage } from "./format";
import { currentOrigin } from "./origin";
import { greetingChannels } from "./transports/discord";
import { joinedChannel, slackMessage } from "./transports/slack";
import type {
  ChatHandlers,
  ChatImage,
  ChatTransport,
  IncomingMessage,
  OutgoingMessage,
} from "./transports/types";
import { WELCOME } from "./welcome";

function harness({
  chat = {},
  calls = [] as unknown[],
  cards = [] as unknown[],
  typing = false,
  answer = "Done",
  reads = [] as unknown[],
  settings = {},
  threads = false,
  thread,
}: {
  chat?: object;
  calls?: unknown[];
  cards?: unknown[];
  typing?: boolean;
  answer?: string;
  reads?: unknown[];
  settings?: object;
  /** The transport can open threads. */
  threads?: boolean;
  /** The agent moves the answer into a thread of this name. */
  thread?: string;
} = {}) {
  const opened: { channelId: string; messageId: string; name: string }[] = [];
  const where = new Map<string, string>();
  const images: { thread: string; image: ChatImage; after: number }[] = [];
  const ran: string[] = [];
  const origins: unknown[] = [];
  const roles: string[] = [];
  const histories: string[][] = [];
  const chats: unknown[] = [];
  const attached: string[] = [];
  const read: unknown[] = [];
  const messages = new Map<string, OutgoingMessage>();
  const typed: string[] = [];
  let handlers: ChatHandlers | undefined;
  const transport: ChatTransport = {
    provider: "slack",
    maxLength: 2_900,
    start: async (next) => {
      handlers = next;
    },
    stop: async () => undefined,
    ...(typing && {
      typing: async (channelId: string) => {
        typed.push(channelId);
      },
    }),
    surroundings: async () => ({
      channel: "alerts",
      earlier: [{ author: "an app", text: "orders_daily failed" }],
    }),
    post: async (target, message) => {
      const id = `bot-${messages.size + 1}`;
      messages.set(id, message);
      where.set(id, target.channelId);
      return id;
    },
    ...(threads && {
      startThread: async (
        channelId: string,
        messageId: string,
        name: string,
      ) => {
        opened.push({ channelId, messageId, name });
        return `T${opened.length}`;
      },
    }),
    update: async (_channel, id, message) => {
      messages.set(id, message);
    },
    postImages: async (target, posted) => {
      for (const image of posted)
        images.push({
          thread: target.threadId ?? target.messageId ?? "",
          image,
          after: messages.size,
        });
    },
  };
  const runtime: AgentRuntime = {
    async turn({ conversation, execute, onText, chat }) {
      chats.push(chat);
      const asked = conversation.messages
        .filter((item) => item.role === "user")
        .at(-1);
      attached.push(...(asked?.attachments.map(({ name }) => name) ?? []));
      histories.push(
        conversation.messages.flatMap((item) =>
          item.role === "user" ? [item.text] : [],
        ),
      );
      for (const call of calls) await execute("execute_action", call);
      for (const range of reads)
        read.push(await execute("read_attachment", range));
      for (const card of cards)
        await execute("show_card", card).catch(() => undefined);
      if (thread && chat?.thread) await chat.thread(thread);
      onText(answer);
    },
  };
  const db = new Database(":memory:");
  let principal: { id: string; role: string } | undefined;
  const context = {
    pluginId: "ai-agent",
    config: configSchema.parse({
      model: { provider: "openai", id: "test", apiKey: "sk-test-0123456789" },
      requestsPerMinute: 60,
      chat,
      ...settings,
    }),
    storage: { openDatabase: () => db },
    logger: {
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
    },
    access: {
      principal: () => principal ?? null,
      runAs: async (role: string, operation: () => Promise<unknown>) => {
        roles.push(role);
        principal = { id: "plugin:ai-agent:bot", role };
        return operation();
      },
      require: async () => undefined,
    },
    services: {
      list: async () => ({ items: [] }),
      get: async () => ({ id: "db", name: "Database" }),
      listActions: async () => [{ id: "wipe" }],
      executeAction: async (_: string, actionId: string) => {
        ran.push(actionId);
        origins.push(currentOrigin());
        return { ok: true };
      },
    },
    plugins: { list: async () => [] },
  } as unknown as PluginContext<Config>;
  const turns = new TurnRunner(runtime, 60_000);
  const bridge = new ChatBridge(turns, context, [transport], 1);
  bridge.start();
  let sent = 0;
  const say = async (message: Partial<IncomingMessage>) => {
    await bridge.idle();
    sent += 1;
    handlers?.onMessage({
      channelId: "C1",
      messageId: `m${sent}`,
      userId: "U1",
      text: "How is the warehouse?",
      direct: false,
      mentioned: true,
      ...message,
    });
  };
  const until = async (done: () => boolean) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      if (done()) return;
      await Bun.sleep(5);
    }
    throw new Error("Never reached the expected state");
  };
  const texts = () => [...messages.values()].map((message) => message.text);
  const posted = () => [...messages.values()];
  const button = () =>
    [...messages.values()].find((message) => message.buttons)?.buttons;
  const press = (userId: string, value: string) =>
    handlers?.onButton({ userId, value });
  return {
    bridge,
    origins,
    say,
    until,
    texts,
    posted,
    button,
    press,
    read,
    join: (channelIds: string[]) => handlers?.onJoined(channelIds),
    ran,
    roles,
    histories,
    chats,
    attached,
    typed,
    images,
    opened,
    where,
  };
}

const wipe = { serviceId: "db", actionId: "wipe", input: {} };

describe("chat bridge", () => {
  it("answers a mention and keeps the thread as one conversation", async () => {
    const chat = harness();
    await chat.say({ text: "first" });
    await chat.until(() => chat.texts().includes("Done"));
    await chat.say({ text: "second", threadId: "m1", mentioned: false });
    await chat.until(() => chat.histories.length === 2);
    expect(chat.histories[1]).toEqual(["first", "second"]);
    expect(chat.roles).toEqual(["viewer", "viewer"]);
  });

  it("posts the answer's cards as pictures after its text", async () => {
    const chat = harness({
      cards: [exampleCards["chart-bars"], { type: "chart", title: "broken" }],
    });
    await chat.say({ text: "revenue by country?" });
    await chat.until(() => chat.images.length > 0);
    expect(chat.texts()).toEqual(["Done"]);
    // The card that did not validate is not drawn.
    expect(chat.images).toHaveLength(1);
    const [posted] = chat.images;
    expect(posted?.thread).toBe("m1");
    expect(posted?.after).toBe(1);
    expect(posted?.image.name).toBe("dsui-chart-1.png");
    expect(posted?.image.alt).toContain("Revenue last week");
    expect(posted?.image.data.subarray(1, 4).toString()).toBe("PNG");
  });

  it("types instead of posting a placeholder where it can", async () => {
    const chat = harness({ typing: true });
    await chat.say({ text: "first" });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.typed[0]).toBe("C1");
    expect(chat.texts()).toEqual(["Done"]);
    await chat.say({ text: "second", replyToId: "bot-1", mentioned: false });
    await chat.until(() => chat.histories.length === 2);
    expect(chat.histories[1]).toEqual(["first", "second"]);
  });

  it("tells the agent where it answers and what was just said", async () => {
    const chat = harness();
    await chat.say({ text: "what is this?" });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.chats[0]).toEqual({
      provider: "slack",
      channel: "alerts",
      direct: false,
      earlier: [{ author: "an app", text: "orders_daily failed" }],
    });
  });

  it("continues what a person asked in a channel when they mention the bot again", async () => {
    const chat = harness();
    await chat.say({ text: "first" });
    await chat.until(() => chat.texts().includes("Done"));
    await chat.say({ text: "and?" });
    await chat.until(() => chat.histories.length === 2);
    expect(chat.histories[1]).toEqual(["first", "and?"]);
  });

  it("does not answer the same person's next channel message unless it mentions the bot", async () => {
    const chat = harness();
    await chat.say({ text: "first" });
    await chat.until(() => chat.texts().includes("Done"));
    await chat.say({ text: "talking to someone else", mentioned: false });
    await Bun.sleep(20);
    expect(chat.histories).toHaveLength(1);
  });

  it("moves a long conversation into a thread it opens, and goes on there", async () => {
    const chat = harness({
      threads: true,
      typing: true,
      thread: "Lakehouse repair",
    });
    await chat.say({ text: "fix the lakehouse" });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.opened).toEqual([
      { channelId: "C1", messageId: "m1", name: "Lakehouse repair" },
    ]);
    expect(chat.where.get("bot-1")).toBe("T1");
    await chat.say({ channelId: "T1", text: "and the GA4 part?" });
    await chat.until(() => chat.histories.length === 2);
    expect(chat.histories[1]).toEqual([
      "fix the lakehouse",
      "and the GA4 part?",
    ]);
    // Inside its own thread there is nothing more to open.
    expect(Object(chat.chats[1]).thread).toBeUndefined();
  });

  it("offers no thread where the platform answers in threads anyway", async () => {
    const chat = harness();
    await chat.say({ text: "fix the lakehouse" });
    await chat.until(() => chat.texts().includes("Done"));
    expect(Object(chat.chats[0]).thread).toBeUndefined();
  });

  it("keeps a direct message as one conversation", async () => {
    const chat = harness();
    await chat.say({ text: "first", direct: true, mentioned: false });
    await chat.until(() => chat.texts().includes("Done"));
    await chat.say({ text: "second", direct: true, mentioned: false });
    await chat.until(() => chat.histories.length === 2);
    expect(chat.histories[1]).toEqual(["first", "second"]);
  });

  it("reads attached files and names the ones it cannot", async () => {
    const chat = harness();
    const file = (name: string, mimeType: string, content: string) => ({
      name,
      mimeType,
      size: content.length,
      load: async () => Buffer.from(content),
    });
    await chat.say({
      text: "",
      files: [
        file("orders.csv", "text/csv", "id\n1"),
        file("report.xls", "application/vnd.ms-excel", "x"),
        file("shot.png", "image/png", "not a png"),
      ],
    });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.attached).toEqual(["orders.csv"]);
    expect(chat.texts()[0]).toContain("report.xls: this file type");
    expect(chat.texts()[0]).toContain("shot.png: it could not be read");
  });

  it("lets the agent read any part of an attached file", async () => {
    const rows = Array.from({ length: 5_000 }, (_, at) => `${at},x`).join("\n");
    const chat = harness({
      reads: [{ name: "big.csv", from: 4_999, lines: 5 }],
    });
    await chat.say({
      text: "check",
      files: [
        {
          name: "big.csv",
          mimeType: "text/csv",
          size: rows.length,
          load: async () => Buffer.from(rows),
        },
      ],
    });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.read).toEqual([
      {
        name: "big.csv",
        totalLines: 5_000,
        text: "4999: 4998,x\n5000: 4999,x",
      },
    ]);
  });

  it("leaves no placeholder when there is nothing to answer", async () => {
    const chat = harness();
    await chat.say({
      text: "",
      files: [
        {
          name: "a.zip",
          mimeType: "application/zip",
          size: 1,
          load: async () => Buffer.from("x"),
        },
      ],
    });
    await Bun.sleep(20);
    expect(chat.texts()).toEqual([
      "I could not read:\n- a.zip: this file type is not supported",
    ]);
  });

  it("ignores messages that are not addressed to it", async () => {
    const chat = harness();
    await chat.say({ mentioned: false });
    await chat.say({ mentioned: false, threadId: "someone-else" });
    await Bun.sleep(20);
    expect(chat.texts()).toEqual([]);
  });

  it("adds the debug line only under answers to the people who asked for it", async () => {
    const chat = harness({ chat: { debugUsers: ["U9"] } });
    await chat.say({ userId: "U9" });
    await chat.until(() =>
      chat.texts().some((text) => text.includes("debug:")),
    );
    const line = chat.texts().find((text) => text.includes("debug:")) ?? "";
    expect(line.startsWith("Done")).toBe(true);
    expect(line).toContain("DSUI ");
    expect(line).toContain("no tools");

    await chat.say({ userId: "U1" });
    await chat.until(() => chat.texts().length > 1);
    expect(chat.texts().filter((text) => text.includes("debug:"))).toHaveLength(
      1,
    );
  });

  it("clear answers with the marker, asks nothing of the model and ends the thread's conversation", async () => {
    const chat = harness();
    await chat.say({ text: "do czego masz dostep?" });
    await chat.until(() => chat.texts().includes("Done"));
    const before = chat.ran.length;
    await chat.say({ text: "clear", threadId: "m1" });
    await chat.until(() =>
      chat.texts().some((text) => text.includes("Context cleared")),
    );
    expect(chat.ran.length).toBe(before);
    expect(
      chat.texts().filter((text) => text.includes("Context cleared")),
    ).toHaveLength(1);
  });

  it("stays out of channels it is not allowed in, and out of DMs", async () => {
    const chat = harness({ chat: { allowedChannels: ["C2"] } });
    await chat.say({});
    await chat.say({ direct: true, channelId: "D1" });
    await Bun.sleep(20);
    expect(chat.texts()).toEqual([]);
    await chat.say({ channelId: "C2" });
    await chat.until(() => chat.texts().includes("Done"));
  });

  it("runs an action only after the person who asked approves it", async () => {
    const chat = harness({ calls: [wipe] });
    await chat.say({});
    await chat.until(() => Boolean(chat.button()));
    const approve = chat.button()?.[0]?.value ?? "";
    expect(chat.press("U2", approve)).toContain("Only the person");
    expect(chat.ran).toEqual([]);
    expect(chat.press("U1", approve)).toBeUndefined();
    await chat.until(() => chat.ran.includes("wipe"));
    await chat.until(() => chat.texts().includes("Approved: **wipe on db**"));
    expect(chat.press("U1", approve)).toContain("no longer waiting");
  });

  it("asks for nothing with full access", async () => {
    const chat = harness({ calls: [wipe], settings: { fullAccess: true } });
    await chat.say({});
    await chat.until(() => chat.ran.includes("wipe"));
    expect(chat.button()).toBeUndefined();
  });

  it("does not run a declined action", async () => {
    const chat = harness({ calls: [wipe] });
    await chat.say({});
    await chat.until(() => Boolean(chat.button()));
    chat.press("U1", chat.button()?.[1]?.value ?? "");
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.ran).toEqual([]);
  });

  it("offers no approval for input too long to read", async () => {
    const chat = harness({
      calls: [{ ...wipe, input: { sql: "x".repeat(3_000) } }],
    });
    await chat.say({});
    await chat.until(() => Boolean(chat.button()));
    expect(chat.button()?.map((item) => item.label)).toEqual(["Decline"]);
  });
});

describe("being added", () => {
  it("says hello once, where it is allowed to", async () => {
    const chat = harness({ chat: { allowedChannels: ["C2"] } });
    chat.join(["C1", "C2", "C3"]);
    await chat.bridge.idle();
    expect(chat.posted()).toEqual([{ text: WELCOME }]);
  });

  it("knows its own invitation from someone else's", () => {
    const event = { type: "member_joined_channel", channel: "C1", user: "B1" };
    expect(joinedChannel(event, "B1")).toBe("C1");
    expect(joinedChannel(event, "B2")).toBeUndefined();
  });

  it("greets a server it just joined, not one it reconnects to", () => {
    const guild = {
      joined_at: "2026-01-01T12:00:00Z",
      system_channel_id: "S",
      channels: [
        { id: "voice", type: 2 },
        { id: "general", type: 0 },
      ],
    };
    const now = Date.parse(guild.joined_at);
    expect(greetingChannels(guild, now + 1_000)).toEqual(["S", "general"]);
    expect(greetingChannels(guild, now + 3_600_000)).toEqual([]);
  });
});

describe("tasks nobody typed", () => {
  const task = (approved: string[] = []) => ({
    provider: "slack" as const,
    channelId: "C1",
    userId: "U1",
    title: "Morning check",
    prompt: "Check the revenue DAG",
    ref: "run-1",
    approved,
  });

  it("stays quiet when there is nothing to report", async () => {
    const chat = harness({ answer: "NOTHING_TO_REPORT" });
    expect(await chat.bridge.runTask(task())).toEqual({
      outcome: "quiet",
      text: "",
    });
    expect(chat.texts()).toEqual([]);
  });

  it("mentions the person only when someone has to look", async () => {
    const chat = harness({ answer: "NEEDS_ATTENTION: the fix did not work" });
    const { outcome } = await chat.bridge.runTask(task());
    expect(outcome).toBe("attention");
    expect(chat.posted()).toEqual([
      { text: "**Morning check**\nthe fix did not work", mention: "U1" },
    ]);
  });

  it("runs what was agreed without a button, and tells plugins where from", async () => {
    const chat = harness({ calls: [wipe] });
    await chat.bridge.runTask(task(["service:db/wipe"]));
    expect(chat.ran).toEqual(["wipe"]);
    expect(chat.button()).toBeUndefined();
    expect(chat.origins).toEqual([
      {
        provider: "slack",
        channelId: "C1",
        userId: "U1",
        role: "viewer",
        ref: "run-1",
      },
    ]);
  });

  it("keeps a task to what was agreed, even with full access", async () => {
    const chat = harness({ calls: [wipe], settings: { fullAccess: true } });
    const running = chat.bridge.runTask(task());
    await chat.until(() => Boolean(chat.button()));
    chat.press("U1", chat.button()?.[1]?.value ?? "");
    await running;
    expect(chat.ran).toEqual([]);
  });

  it("does not take a plugin's name for a service's", async () => {
    const chat = harness({ calls: [wipe] });
    const running = chat.bridge.runTask(task(["plugin:db/wipe"]));
    await chat.until(() => Boolean(chat.button()));
    chat.press("U1", chat.button()?.[1]?.value ?? "");
    await running;
    expect(chat.ran).toEqual([]);
  });

  it("asks for anything else, and only the person who set it up may answer", async () => {
    const chat = harness({ calls: [wipe] });
    const running = chat.bridge.runTask(task());
    await chat.until(() => Boolean(chat.button()));
    const approve = chat.button()?.[0]?.value ?? "";
    expect(chat.press("U2", approve)).toContain("Only the person");
    chat.press("U1", approve);
    await running;
    expect(chat.ran).toEqual(["wipe"]);
  });

  it("refuses a channel the bot may not post in", async () => {
    const chat = harness({ chat: { allowedChannels: ["C2"] } });
    await expect(chat.bridge.runTask(task())).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("chat formatting", () => {
  it("writes Slack markup without letting text notify anyone", () => {
    expect(
      slackText(
        "## Health\n**ok** <!channel> [logs](https://x.io/a) `**raw**`",
      ),
    ).toBe("*Health*\n*ok* &lt;!channel&gt; <https://x.io/a|logs> `**raw**`");
  });

  it("keeps code blocks closed when it splits a long answer", () => {
    const parts = splitMessage(`\`\`\`\n${"row\n".repeat(20)}\`\`\``, 40);
    expect(parts.length).toBeGreaterThan(1);
    for (const part of parts) {
      expect(part.length).toBeLessThanOrEqual(40);
      expect((part.match(/```/g)?.length ?? 0) % 2).toBe(0);
    }
  });

  it("reads a Slack mention with its files and skips bots", () => {
    const event = {
      type: "message",
      channel: "C1",
      user: "U1",
      text: "<@B1> status",
      ts: "1.0",
      subtype: "file_share",
      files: [
        {
          name: "a.sql",
          size: 3,
          url_private_download: "https://files.slack.com/a",
        },
      ],
    };
    const read = (next: object) => slackMessage(next, "B1", "xoxb");
    expect(read(event)).toMatchObject({
      text: "status",
      mentioned: true,
      files: [{ name: "a.sql", size: 3 }],
    });
    // The same mention also arrives as app_mention, which is not read twice.
    expect(read({ ...event, type: "app_mention" })).toBeUndefined();
    expect(read({ ...event, bot_id: "x" })).toBeUndefined();
    expect(read({ ...event, subtype: "message_changed" })).toBeUndefined();
  });
});
