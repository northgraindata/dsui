/**
 * Both sides of the task contract loaded in the real plugin host, with the
 * chat relay played by a fake server.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  defineAction,
  definePlugin,
  type PluginContext,
  PluginRequestError,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import { PluginRuntime } from "../../../server/src/plugins/runtime";
import type { AgentRuntime } from "../agent/agent";
import { createAiAgentPlugin } from "../plugin";

type Turn = Parameters<AgentRuntime["turn"]>[0];
type Call = Record<string, unknown>;

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const until = async (done: () => boolean) => {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (done()) return;
    await Bun.sleep(5);
  }
  throw new Error("Never reached the expected state");
};

async function host(
  options: {
    model?: (turn: Turn) => Promise<void>;
    gate?: (call: Call) => unknown;
    answer?: (input: Call) => void;
    config?: Record<string, unknown>;
    /** Who the provider says the task acts for. */
    owner?: () => string | undefined;
  } = {},
) {
  const ran: string[] = [];
  const gated: Call[] = [];
  const answers: { input: Call; press: unknown }[] = [];
  const sent: Call[] = [];
  const events: unknown[] = [];
  const managed: unknown[] = [];
  let provider: PluginContext<unknown> | undefined;

  const original = globalThis.fetch;
  globalThis.fetch = (async (url: URL, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    if (url.pathname.endsWith("/inbox")) {
      if (!body.probe) await Bun.sleep(10);
      return Response.json({ events: body.probe ? [] : events.splice(0) });
    }
    if (url.pathname.endsWith("/send")) {
      sent.push(body);
      return Response.json({
        messageId: body.messageId ?? `posted-${sent.length}`,
      });
    }
    return Response.json({});
  }) as unknown as typeof fetch;

  const tasks = definePlugin({
    metadata: {
      id: "ai-employees-pro",
      name: "Tasks",
      version: "1.0.0",
      apiVersion: 1,
      category: "AI",
    },
    configSchema: z.object({}),
    setup(registry) {
      registry.action(
        defineAction({
          id: "task-gate",
          input: z.record(z.unknown()),
          permission: "execute",
          run: (call) => {
            if (call.tool === "verify-principal") {
              const { principalId } = call.input as { principalId: string };
              return principalId === options.owner?.()
                ? { decision: "allow" }
                : { decision: "deny", message: "Not the owner" };
            }
            gated.push(call);
            return options.gate?.(call) ?? { decision: "allow" };
          },
        }),
      );
      registry.action(
        defineAction({
          id: "answer-from-chat",
          input: z.record(z.unknown()),
          permission: "inspect",
          run: async (input) => {
            const press = await provider?.plugins.queryResource(
              "ai-agent",
              "current-press",
              {},
            );
            answers.push({ input, press });
            options.answer?.(input);
            return {};
          },
        }),
      );
    },
    start: (context) => {
      provider = context;
    },
  });

  // Stands for a plugin that manages things, such as workspace management.
  const workspace = definePlugin({
    metadata: {
      id: "workspace-management-pro",
      name: "Workspace",
      version: "1.0.0",
      apiVersion: 1,
      category: "AI",
    },
    configSchema: z.object({}),
    setup(registry) {
      registry.action(
        defineAction({
          id: "apply-changes",
          input: z.object({ principalId: z.string().optional() }),
          permission: "manage",
          run: async () => {
            const turn = (await provider?.plugins.queryResource(
              "ai-agent",
              "current-turn",
              {},
            )) as { principalId?: string } | null;
            if (!turn?.principalId)
              throw new PluginRequestError("No person", 403);
            managed.push(turn.principalId);
            return { applied: true };
          },
        }),
      );
    },
  });

  const agent = createAiAgentPlugin({
    turn: async (turn) => {
      await options.model?.(turn);
      turn.onText("Step finished");
    },
  });

  const dataDir = mkdtempSync(join(tmpdir(), "dsui-tasks-"));
  const runtime = new PluginRuntime(
    {
      list: async () => ({ items: [{ id: "db", name: "Database" }] }),
      get: async () => ({ id: "db", name: "Database" }),
      listActions: async () => [
        { id: "wipe", permission: "execute" },
        { id: "analyze", permission: "execute", safe: true },
      ],
      listResources: async () => [{ id: "tables" }],
      queryResource: async () => ({ tables: ["orders"] }),
      executeAction: async (_: string, actionId: string) => {
        ran.push(actionId);
        return { ok: true };
      },
    } as never,
    async (name) => ({
      default: { agent, tasks, workspace }[name as "agent"],
    }),
    { dataDir },
  );
  cleanups.push(async () => {
    await runtime.close();
    globalThis.fetch = original;
    rmSync(dataDir, { recursive: true, force: true });
  });
  await runtime.load({
    "ai-agent": {
      package: "agent",
      enabled: true,
      config: {
        model: { provider: "openai", id: "test", apiKey: "sk-test-0123456789" },
        chat: {
          relay: {
            url: "https://relay.test/assistant",
            secret: "shared",
            workspaceId: "w1",
            providers: ["discord"],
          },
        },
        ...options.config,
      },
    },
    "ai-employees-pro": { package: "tasks", enabled: true, config: {} },
    "workspace-management-pro": {
      package: "workspace",
      enabled: true,
      config: {},
    },
  } as never);
  await until(() => Boolean(provider));
  const call = (actionId: string, input: unknown) => {
    if (!provider) throw new Error("not started");
    return provider.plugins.executeAction("ai-agent", actionId, input);
  };
  const query = (resourceId: string) =>
    provider?.plugins.queryResource("ai-agent", resourceId, {});
  const step = (over: Call = {}) =>
    call("run-step", {
      taskId: "t1",
      token: "step-token-1",
      prompt: "Do the next step",
      serviceIds: ["db"],
      timeoutSeconds: 30,
      maxToolCalls: 10,
      ...over,
    }) as Promise<{ status: string; text: string; error?: string }>;
  const press = (userId: string, value: string) =>
    events.push({
      type: "button",
      id: crypto.randomUUID(),
      provider: "discord",
      channelId: "C1",
      userId,
      value,
    });
  return { call, query, step, press, ran, gated, answers, sent, managed };
}

const action = (actionId: string) => ({
  serviceId: "db",
  actionId,
  input: {},
  summary: "Run the action in the test",
});

describe("run-step in the host", () => {
  it("asks the gate around every tool call and never waits for approval", async () => {
    const results: unknown[] = [];
    const app = await host({
      model: async ({ execute }) => {
        results.push(await execute("list_services", {}));
        results.push(await execute("execute_action", action("wipe")));
        results.push(await execute("execute_action", action("analyze")));
      },
    });
    const result = await app.step();
    expect(result).toEqual({ status: "completed", text: "Step finished" });
    expect(app.ran).toEqual(["wipe", "analyze"]);
    expect(
      app.gated.map(({ phase, tool, safe }) => [phase, tool, safe]),
    ).toEqual([
      ["before", "list_services", undefined],
      ["after", "list_services", undefined],
      ["before", "execute_action", false],
      ["after", "execute_action", undefined],
      ["before", "execute_action", true],
      ["after", "execute_action", undefined],
    ]);
    for (const call of app.gated) {
      expect(call.taskId).toBe("t1");
      expect(call.token).toBe("step-token-1");
    }
    expect(JSON.stringify(results)).not.toContain("step-token-1");
  });

  it("runs nothing that is denied, reused, unanswered or garbled", async () => {
    for (const gate of [
      () => ({ decision: "deny", message: "Not in scope" }),
      () => ({ decision: "reuse", output: { ok: "from before" } }),
      () => {
        throw new PluginRequestError("Gate is down", 409);
      },
      () => ({ decision: "perhaps" }),
    ]) {
      const results: unknown[] = [];
      const app = await host({
        gate,
        model: async ({ execute }) => {
          results.push(
            await execute("execute_action", action("wipe")).catch(
              () => "failed",
            ),
          );
        },
      });
      expect((await app.step()).status).toBe("completed");
      expect(app.ran).toEqual([]);
      expect(app.gated.filter((call) => call.phase === "after")).toEqual([]);
      expect(results).toHaveLength(1);
      for (const cleanup of cleanups.splice(0)) await cleanup();
    }
  });

  it("ends the step when the gate says stop", async () => {
    const app = await host({
      gate: () => ({ decision: "deny", message: "Paused", stop: true }),
      model: async ({ execute, signal }) => {
        await execute("execute_action", action("wipe"));
        await Bun.sleep(5);
        signal.throwIfAborted();
        await execute("execute_action", action("analyze"));
      },
    });
    expect((await app.step()).status).toBe("stopped");
    expect(app.gated).toHaveLength(1);
    expect(app.ran).toEqual([]);
  });

  it("refuses an input the gate could only see in part", async () => {
    const app = await host({
      model: async ({ execute }) => {
        await execute("execute_action", {
          ...action("wipe"),
          input: { script: "x".repeat(30_000) },
        });
      },
    });
    await app.step();
    expect(app.gated).toEqual([]);
    expect(app.ran).toEqual([]);
  });

  it("tells the provider which turn is running, and only then", async () => {
    let inside: unknown;
    const app = await host({
      model: async ({ execute }) => {
        inside = await execute("query_plugin_resource", {
          pluginId: "ai-agent",
          resourceId: "current-turn",
          input: {},
        });
      },
    });
    await app.step();
    expect(inside).toMatchObject({
      data: {
        conversationId: expect.any(String),
        messageId: expect.any(String),
      },
    });
    expect(await app.query("current-turn")).toBeNull();
    expect(await app.query("task-capabilities")).toEqual({
      allowAutoMode: true,
      allowActionExecution: true,
    });
  });

  it("keeps the model away from calls that are not its to make", async () => {
    const refused: string[] = [];
    const app = await host({
      model: async ({ execute }) => {
        for (const [pluginId, actionId] of [
          ["ai-agent", "run-step"],
          ["ai-agent", "post-progress"],
          ["ai-agent", "post-update"],
          ["ai-employees-pro", "task-gate"],
          ["ai-employees-pro", "answer-from-chat"],
        ])
          await execute("execute_plugin_action", {
            pluginId,
            actionId,
            input: {},
          }).catch((error: Error) => refused.push(error.message));
      },
    });
    await app.step();
    expect(refused).toHaveLength(5);
    for (const message of refused)
      expect(message).toContain("may not call this action");
    expect(app.gated).toEqual([]);
  });

  it("keeps room for people: a fifth step is told it is busy", async () => {
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    let started = 0;
    const app = await host({
      model: async () => {
        started++;
        await held;
      },
    });
    const running = [1, 2, 3, 4].map(() => app.step());
    await until(() => started === 4);
    expect(await app.step()).toEqual({
      status: "error",
      text: "",
      error: "busy",
    });
    release();
    for (const result of await Promise.all(running))
      expect(result.status).toBe("completed");
  });
});

describe("who a step acts for", () => {
  const apply = {
    pluginId: "workspace-management-pro",
    actionId: "apply-changes",
    // Whatever the model puts in its input, it names nobody.
    input: { principalId: "mallory" },
    summary: "Apply the changes in the test",
  };
  const run = async (over: Call, owner: () => string | undefined) => {
    const results: unknown[] = [];
    const app = await host({
      owner,
      config: { tasks: { role: "admin" } },
      model: async ({ execute }) => {
        results.push(await execute("execute_plugin_action", apply));
      },
    });
    await app.step({ maxRole: "admin", ...over });
    return { app, results };
  };

  it("lets a plugin see the confirmed person", async () => {
    const { app } = await run({ principalId: "ola" }, () => "ola");
    expect(app.managed).toEqual(["ola"]);
    expect(app.gated.map((call) => call.phase)).toEqual(["before", "after"]);
  });

  it("keeps plugins closed for a step that names nobody", async () => {
    const { app, results } = await run({}, () => "ola");
    expect(app.managed).toEqual([]);
    expect(app.gated).toEqual([]);
    expect(JSON.stringify(results)).toContain("may not use this plugin");
  });

  it("does not run a step whose person cannot be confirmed", async () => {
    for (const [principalId, owner] of [
      ["mallory", "ola"],
      ["plugin:ai-agent:bot:admin", "plugin:ai-agent:bot:admin"],
    ]) {
      const { app, results } = await run({ principalId }, () => owner);
      expect(results).toEqual([]);
      expect(app.managed).toEqual([]);
      for (const cleanup of cleanups.splice(0)) await cleanup();
    }
  });

  it("checks again for every call, so a withdrawn grant counts", async () => {
    let owner: string | undefined = "ola";
    const app = await host({
      owner: () => owner,
      config: { tasks: { role: "admin" } },
      model: async ({ execute }) => {
        await execute("execute_plugin_action", apply);
        owner = undefined;
        await execute("execute_plugin_action", apply);
      },
    });
    await app.step({ maxRole: "admin", principalId: "ola" });
    expect(app.managed).toEqual(["ola"]);
  });

  it("names the person only inside the step", async () => {
    const seen: unknown[] = [];
    const app = await host({
      owner: () => "ola",
      model: async ({ execute }) => {
        seen.push(
          await execute("query_plugin_resource", {
            pluginId: "ai-agent",
            resourceId: "current-turn",
            input: {},
          }),
        );
      },
    });
    await app.step({ principalId: "ola" });
    expect(seen[0]).toMatchObject({ data: { principalId: "ola" } });
    expect(await app.query("current-turn")).toBeNull();
  });
});

describe("post-progress through the relay", () => {
  const place = { provider: "discord", channelId: "C1", userId: "U1" };
  const decision = {
    taskId: "t1",
    decisionId: "d1",
    planVersion: 2,
    choices: [
      { id: "yes", label: "Yes, subtract them" },
      { id: "no", label: "No" },
    ],
    explanation: "Subtracting refunds shows what you kept.",
  };
  type Sent = {
    messageId?: string;
    userId?: string;
    message: {
      text: string;
      mention?: string;
      buttons?: { label: string; value: string }[];
    };
  };
  const question = async (answer?: (input: Call) => void) => {
    const app = await host({ answer });
    await app.call("post-progress", {
      ...place,
      key: "t1:d1",
      text: "Should the report subtract refunds?",
      decision,
    });
    const [posted] = app.sent as Sent[];
    return { app, buttons: posted?.message.buttons ?? [], posted };
  };
  const last = (app: { sent: Call[] }) => app.sent.at(-1) as unknown as Sent;

  it("carries a real press to the provider, once", async () => {
    const { app, buttons, posted } = await question();
    expect(posted?.message.mention).toBe("U1");
    expect(buttons.map((button) => button.label)).toEqual([
      "Yes, subtract them",
      "No",
      "Explain the difference",
    ]);
    for (const button of buttons)
      expect(button.value.length).toBeLessThanOrEqual(100);

    app.press("U2", buttons[0]?.value ?? "");
    await until(() => app.sent.length === 2);
    expect(last(app).message.text).toBe(
      "Only the person who asked can answer this.",
    );
    app.press("U1", buttons[2]?.value ?? "");
    await until(() => app.sent.length === 3);
    expect(last(app).message.text).toBe(decision.explanation);
    expect(app.answers).toEqual([]);

    app.press("U1", buttons[0]?.value ?? "");
    await until(() => last(app).message.text.includes("Answer sent"));
    expect(app.answers).toEqual([
      {
        input: {
          taskId: "t1",
          decisionId: "d1",
          planVersion: 2,
          choice: "yes",
        },
        press: place,
      },
    ]);
    expect(last(app).messageId).toBe("posted-1");
    expect(last(app).message.buttons).toEqual([]);
    expect(await app.query("current-press")).toBeNull();

    app.press("U1", buttons[0]?.value ?? "");
    await until(
      () => last(app).message.text === "This question is no longer open.",
    );
    expect(app.answers).toHaveLength(1);
  });

  it("expires buttons when the question changes", async () => {
    const { app, buttons } = await question();
    await app.call("post-progress", {
      ...place,
      key: "t1:d1",
      text: "The plan changed. Subtract refunds?",
      decision: { ...decision, planVersion: 3 },
    });
    app.press("U1", buttons[0]?.value ?? "");
    await until(
      () => last(app).message.text === "This question is no longer open.",
    );
    expect(app.answers).toEqual([]);
  });

  it("shows why the provider refused", async () => {
    const { app, buttons } = await question(() => {
      throw new PluginRequestError("This question has expired", 409);
    });
    app.press("U1", buttons[1]?.value ?? "");
    await until(() => last(app).message.text === "This question has expired");
    expect(last(app).message.mention).toBe("U1");
  });

  it("edits one message, latest text wins, without credentials", async () => {
    const app = await host();
    const post = (text: string) =>
      app.call("post-progress", { ...place, key: "t1", text });
    await post("Step 1 of 3");
    await post("Step 2 of 3");
    await post("Step 3 of 3, password=hunter2");
    // Later edits wait for the edit interval.
    expect(app.sent).toHaveLength(1);
    await Bun.sleep(5_200);
    expect(app.sent).toHaveLength(2);
    expect(last(app).messageId).toBe("posted-1");
    expect(last(app).message.text).toBe("Step 3 of 3, password=[REDACTED]");
  }, 10_000);
});
