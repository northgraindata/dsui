import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { AgentRuntime } from "../agent/agent";
import { type Config, configSchema } from "../agent/model";
import { TurnRunner } from "../agent/turn";
import { ChatBridge } from "./bridge";
import { slackText, splitMessage } from "./format";
import { slackMessage } from "./transports/slack";
import type {
  ChatHandlers,
  ChatTransport,
  IncomingMessage,
  OutgoingMessage,
} from "./transports/types";

function harness({
  chat = {},
  calls = [] as unknown[],
  typing = false,
}: {
  chat?: object;
  calls?: unknown[];
  typing?: boolean;
} = {}) {
  const ran: string[] = [];
  const roles: string[] = [];
  const histories: string[][] = [];
  const chats: unknown[] = [];
  const attached: string[] = [];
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
    post: async (_target, message) => {
      const id = `bot-${messages.size + 1}`;
      messages.set(id, message);
      return id;
    },
    update: async (_channel, id, message) => {
      messages.set(id, message);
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
      onText("Done");
    },
  };
  const db = new Database(":memory:");
  let principal: { id: string; role: string } | undefined;
  const context = {
    pluginId: "ai-agent",
    config: configSchema.parse({
      model: { provider: "openai", id: "test", apiKey: "k" },
      requestsPerMinute: 60,
      chat,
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
  const button = () =>
    [...messages.values()].find((message) => message.buttons)?.buttons;
  const press = (userId: string, value: string) =>
    handlers?.onButton({ userId, value });
  return {
    say,
    until,
    texts,
    button,
    press,
    ran,
    roles,
    histories,
    chats,
    attached,
    typed,
  };
}

const wipe = {
  serviceId: "db",
  actionId: "wipe",
  input: {},
  summary: "Wipes the db service.",
};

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
        file("report.xlsx", "application/vnd.ms-excel", "x"),
        file("shot.png", "image/png", "not a png"),
      ],
    });
    await chat.until(() => chat.texts().includes("Done"));
    expect(chat.attached).toEqual(["orders.csv"]);
    expect(chat.texts()[0]).toContain("report.xlsx: this file type");
    expect(chat.texts()[0]).toContain("shot.png: it could not be read");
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
    expect(chat.texts()).toContain(
      "**Wipe in Database**?\nWipes the db service.\n```\n{}\n```",
    );
    const approve = chat.button()?.[0]?.value ?? "";
    expect(chat.press("U2", approve)).toContain("Only the person");
    expect(chat.ran).toEqual([]);
    expect(chat.press("U1", approve)).toBeUndefined();
    await chat.until(() => chat.ran.includes("wipe"));
    await chat.until(() =>
      chat.texts().includes("Approved: **Wipe in Database**"),
    );
    expect(chat.press("U1", approve)).toContain("no longer waiting");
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
