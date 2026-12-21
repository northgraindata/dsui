import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { AgentRuntime } from "./agent/agent";
import { pausableTimeout } from "./agent/approvals";
import { type Config, type Conversation, configSchema } from "./agent/model";
import { createAiAgentPlugin } from "./plugin";

type Procedure = {
  id: string;
  input: { parse(value: unknown): unknown };
  handler(context: unknown, input: unknown): unknown;
};

const wipe = {
  serviceId: "db",
  actionId: "wipe",
  input: {},
  summary: "Wipes the db service.",
};
const analyze = {
  serviceId: "db",
  actionId: "analyze",
  input: {},
  summary: "Analyzes the db service.",
};

/** A model that calls the given actions in order and keeps what came back. */
function harness(
  calls: {
    name: "execute_action" | "execute_plugin_action";
    input: unknown;
  }[],
  options: { approvalTimeoutMs?: number; allowAutoMode?: boolean } = {},
) {
  const ran: string[] = [];
  const answers: unknown[] = [];
  let mayExecute = true;
  let queue = calls;
  const runtime: AgentRuntime = {
    async turn({ execute, onText }) {
      for (const call of queue)
        answers.push(await execute(call.name, call.input));
      onText("Done");
    },
  };
  const db = new Database(":memory:");
  const context = {
    config: configSchema.parse({
      model: { provider: "openai", id: "test", apiKey: "k" },
      requestsPerMinute: 60,
      allowAutoMode: options.allowAutoMode,
    }),
    storage: { openDatabase: () => db },
    access: {
      principal: () => ({ id: "me" }),
      require: async (_id: string, permission: string) => {
        if (permission === "execute" && !mayExecute)
          throw new Error("Insufficient permission");
      },
    },
    services: {
      list: async () => ({ items: [] }),
      get: async () => ({ id: "db", name: "Database" }),
      listActions: async () => [{ id: "wipe" }, { id: "analyze", safe: true }],
      executeAction: async (_: string, actionId: string) => {
        ran.push(actionId);
        return { ok: true };
      },
    },
    plugins: {
      list: async () => [],
      get: async (id: string) => ({ id, name: "Code repositories" }),
      listActions: async () => [{ id: "open-draft-change", previews: true }],
      previewAction: async () => ({
        title: "Open a draft pull request",
        target: "northgrain/analytics",
        details: [{ label: "Into", value: "main" }],
        changes: [
          {
            path: "models/orders.sql",
            status: "modified",
            added: 1,
            removed: 1,
            diff: "@@ -1,1 +1,1 @@\n-select 1\n+select 2",
          },
        ],
      }),
      executeAction: async (_: string, actionId: string) => {
        ran.push(actionId);
        return { ok: true };
      },
    },
  } as unknown as PluginContext<Config>;
  const procedures = new Map<string, Procedure>();
  const plugin = createAiAgentPlugin(runtime, options);
  plugin.setup(
    {
      slot: () => undefined,
      procedure: (item: Procedure) => procedures.set(item.id, item),
      resource: () => undefined,
      action: () => undefined,
    } as never,
    context.config,
  );
  const call = async <T>(id: string, input: unknown = {}) => {
    const procedure = procedures.get(id);
    if (!procedure) throw new Error(id);
    return (await procedure.handler(
      context,
      procedure.input.parse(input),
    )) as T;
  };
  const send = async (next = calls) => {
    queue = next;
    return (
      await call<{ conversationId: string }>("send", { message: "Fix it" })
    ).conversationId;
  };
  const read = async (conversationId: string) =>
    (
      await call<{ conversation: Conversation }>("state", {
        conversationId,
        includeServices: false,
        includeHistory: false,
      })
    ).conversation;
  const until = async (
    conversationId: string,
    done: (conversation: Conversation) => boolean,
  ) => {
    for (let attempt = 0; attempt < 200; attempt++) {
      const conversation = await read(conversationId);
      if (done(conversation)) return conversation;
      await Bun.sleep(5);
    }
    throw new Error("Never reached the expected state");
  };
  const waiting = async (id: string) =>
    (
      await until(id, (c) => c.tools.some((t) => t.status === "waiting"))
    ).tools.find(
      (t) => t.status === "waiting",
    ) as Conversation["tools"][number];
  const finished = (id: string) => until(id, (c) => c.status !== "running");
  const revokeExecute = () => {
    mayExecute = false;
  };
  return { call, send, waiting, finished, ran, answers, revokeExecute };
}

const one = [{ name: "execute_action" as const, input: wipe }];

describe("action approvals", () => {
  it("holds an action until it is allowed, and asks again next time", async () => {
    const test = harness(one);
    const id = await test.send();
    const tool = await test.waiting(id);
    expect(tool.approval).toEqual({
      safe: false,
      summary: "Wipes the db service.",
    });
    expect(test.ran).toEqual([]);
    await test.call("decide", {
      conversationId: id,
      toolId: tool.id,
      decision: "once",
    });
    await test.finished(id);
    expect(test.ran).toEqual(["wipe"]);
    const again = await test.send();
    await test.waiting(again);
    expect(test.ran).toEqual(["wipe"]);
    await test.call("cancel", { conversationId: again });
    await test.finished(again);
  });

  it("runs nothing when declined and tells the model so", async () => {
    const test = harness(one);
    const id = await test.send();
    const tool = await test.waiting(id);
    await test.call("decide", {
      conversationId: id,
      toolId: tool.id,
      decision: "decline",
    });
    const conversation = await test.finished(id);
    expect(test.ran).toEqual([]);
    expect(conversation.tools[0]?.status).toBe("declined");
    expect(JSON.stringify(test.answers[0])).toContain("declined");
  });

  it("shows what a plugin action would do, however large its input", async () => {
    const test = harness([
      {
        name: "execute_plugin_action",
        input: {
          pluginId: "code-repository",
          actionId: "open-draft-change",
          input: { changes: [{ path: "a", content: "x".repeat(25_000) }] },
          summary: "Fixes orders.",
        },
      },
    ]);
    const id = await test.send();
    const tool = await test.waiting(id);
    expect(tool.approval?.summary).toBe("Fixes orders.");
    expect(tool.approval?.preview?.title).toBe("Open a draft pull request");
    expect(tool.approval?.preview?.changes[0]?.diff).toContain("+select 2");
    await test.call("decide", {
      conversationId: id,
      toolId: tool.id,
      decision: "once",
    });
    await test.finished(id);
    expect(test.ran).toEqual(["open-draft-change"]);
  });

  it("refuses an action whose input is too large to show on the card", async () => {
    const test = harness([
      {
        name: "execute_action",
        input: {
          serviceId: "db",
          actionId: "wipe",
          input: { pad: "x".repeat(25_000) },
          summary: "Wipes the db service.",
        },
      },
    ]);
    const id = await test.send();
    const conversation = await test.finished(id);
    expect(conversation.tools[0]?.status).toBe("declined");
    expect(test.ran).toEqual([]);
    expect(JSON.stringify(test.answers[0])).toContain("too large");
  });

  it("does not let someone who lost the role approve the held action", async () => {
    const test = harness(one);
    const id = await test.send();
    const tool = await test.waiting(id);
    test.revokeExecute();
    await expect(
      test.call("decide", {
        conversationId: id,
        toolId: tool.id,
        decision: "once",
      }),
    ).rejects.toThrow("Insufficient permission");
    const conversation = await test.finished(id);
    expect(conversation.tools[0]?.status).toBe("declined");
    expect(test.ran).toEqual([]);
  });

  it("runs nothing when stopped or left unanswered", async () => {
    const stopped = harness(one);
    const id = await stopped.send();
    await stopped.waiting(id);
    await stopped.call("cancel", { conversationId: id });
    expect((await stopped.finished(id)).tools[0]?.status).toBe("declined");
    expect(stopped.ran).toEqual([]);

    const ignored = harness(one, { approvalTimeoutMs: 20 });
    const other = await ignored.send();
    expect((await ignored.finished(other)).tools[0]?.status).toBe("declined");
    expect(ignored.ran).toEqual([]);
  });

  it("always allow on a card turns asking off altogether", async () => {
    const test = harness(one);
    const id = await test.send();
    const tool = await test.waiting(id);
    await test.call("decide", {
      conversationId: id,
      toolId: tool.id,
      decision: "always",
    });
    await test.finished(id);
    await test.finished(
      await test.send([{ name: "execute_action", input: analyze }]),
    );
    expect(test.ran).toEqual(["wipe", "analyze"]);
  });

  it("choosing always allow releases what is already waiting", async () => {
    const test = harness(one);
    const id = await test.send();
    await test.waiting(id);
    await test.call("approvals", { mode: "all" });
    await test.finished(id);
    expect(test.ran).toEqual(["wipe"]);
  });

  it("an administrator can turn always allow off", async () => {
    const test = harness(one, { allowAutoMode: false });
    await expect(test.call("approvals", { mode: "all" })).rejects.toThrow(
      "turned off",
    );
    const id = await test.send();
    const tool = await test.waiting(id);
    await expect(
      test.call("decide", {
        conversationId: id,
        toolId: tool.id,
        decision: "always",
      }),
    ).rejects.toThrow("turned off");
    expect(test.ran).toEqual([]);
    await test.call("cancel", { conversationId: id });
    await test.finished(id);
  });

  it("allow safe runs only declared safe actions without asking", async () => {
    const test = harness([
      { name: "execute_action", input: analyze },
      { name: "execute_action", input: wipe },
    ]);
    await test.call("approvals", { mode: "safe" });
    const id = await test.send();
    await test.waiting(id);
    expect(test.ran).toEqual(["analyze"]);
    await test.call("cancel", { conversationId: id });
    await test.finished(id);
    expect(test.ran).toEqual(["analyze"]);
  });

  it("always allow mode asks for nothing", async () => {
    const test = harness(one);
    await test.call("approvals", { mode: "all" });
    await test.finished(await test.send());
    expect(test.ran).toEqual(["wipe"]);
  });

  it("refuses an answer for something that is not waiting", async () => {
    const test = harness(one);
    const id = await test.send();
    await test.waiting(id);
    await expect(
      test.call("decide", {
        conversationId: id,
        toolId: "guess",
        decision: "once",
      }),
    ).rejects.toThrow("no longer waiting");
    expect(test.ran).toEqual([]);
    await test.call("cancel", { conversationId: id });
    await test.finished(id);
  });
});

describe("turn time budget", () => {
  it("does not run while a person is being asked", async () => {
    let expired = false;
    const timeout = pausableTimeout(30, () => {
      expired = true;
    });
    timeout.pause();
    await Bun.sleep(60);
    expect(expired).toBe(false);
    timeout.resume();
    await Bun.sleep(60);
    expect(expired).toBe(true);
  });
});
