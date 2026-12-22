import { Database } from "bun:sqlite";
import { describe, expect, it } from "bun:test";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import type { AgentRuntime } from "../agent/agent";
import { type Config, configSchema } from "../agent/model";
import { listSkills, readSkill } from "../agent/skills";
import { TurnRunner } from "../agent/turn";
import type { ChatTransport } from "../chat/transports/types";
import { history } from "../storage/database";
import { TaskProgress } from "./progress";
import { redactText } from "./redact";
import { runStep, sessionSchema, stepSchema } from "./steps";
import { withTurn } from "./turn-context";

const nothing = () => undefined;

function harness(config: object = {}) {
  const db = new Database(":memory:");
  const roles: string[] = [];
  let principal: { id: string; role: string } | null = null;
  const context = {
    pluginId: "ai-agent",
    config: configSchema.parse({
      model: { provider: "openai", id: "test", apiKey: "sk-test-0123456789" },
      ...config,
    }),
    storage: { openDatabase: () => db },
    logger: { info: nothing, warn: nothing, error: nothing },
    access: {
      principal: () => principal,
      require: async () => nothing(),
      runAs: async (role: string, operation: () => Promise<unknown>) => {
        roles.push(role);
        principal = { id: "local", role: "owner" };
        return operation();
      },
    },
    plugins: { list: async () => [], get: async () => null },
  } as unknown as PluginContext<Config>;
  return { context, roles };
}

const runtime = (
  turn: AgentRuntime["turn"] = async ({ onText }) => onText("Done"),
): TurnRunner => new TurnRunner({ turn }, 1_000);
const step = (over: object = {}) =>
  stepSchema.parse({ taskId: "t", token: "secret", prompt: "Go", ...over });

describe("task steps", () => {
  it("never runs above the owner's role or the configured one", async () => {
    for (const [configured, maxRole, expected] of [
      [undefined, undefined, "operator"],
      [undefined, "viewer", "viewer"],
      [undefined, "admin", "operator"],
      ["admin", "admin", "admin"],
      ["viewer", "admin", "viewer"],
    ]) {
      const { context, roles } = harness(
        configured ? { tasks: { role: configured } } : {},
      );
      await runStep(context, runtime(), step(maxRole ? { maxRole } : {}));
      expect(roles).toEqual([expected as string]);
    }
  });

  it("cannot be started from inside an answer", async () => {
    const { context, roles } = harness();
    await expect(
      withTurn({ conversationId: "c", messageId: "m" }, () =>
        runStep(context, runtime(), step()),
      ),
    ).rejects.toThrow("inside an answer");
    expect(roles).toEqual([]);
  });

  it("stays out of the chat history, even for the local owner", async () => {
    const { context } = harness();
    await runStep(context, runtime(), step());
    expect(await history(context)).toEqual([]);
  });

  it("reports usage, and an error without the model key", async () => {
    const { context } = harness();
    const used = await runStep(
      context,
      runtime(async ({ onUsage }) => onUsage?.(1234)),
      step(),
    );
    expect(used.usage).toEqual({ tokens: 1234 });
    const failed = await runStep(
      context,
      runtime(async () => {
        throw new Error("Bad key sk-test-0123456789");
      }),
      step(),
    );
    expect(failed.status).toBe("error");
    expect(failed.error).not.toContain("sk-test-0123456789");
  });
});

describe("task progress", () => {
  it("posts again when its message was deleted", async () => {
    const { context } = harness();
    const posted: string[] = [];
    let deleted = false;
    const transport = {
      maxLength: 2_000,
      post: async () => `m${posted.push("post")}`,
      update: async () => {
        if (deleted)
          throw Object.assign(new Error("Unknown Message"), { code: 10008 });
      },
    } as unknown as ChatTransport;
    const progress = new TaskProgress(context, () => transport, nothing, 0);
    const post = (text: string) =>
      progress.post({
        provider: "discord",
        channelId: "C",
        userId: "U",
        key: "t",
        text,
      });
    await post("one");
    await post("two");
    expect(posted).toHaveLength(1);
    deleted = true;
    await post("three");
    expect(posted).toHaveLength(2);
  });

  it("removes what looks like a credential", () => {
    const text = redactText(
      "postgres://admin:pw123@db:5432 Bearer abcdefgh12345 token: xyz\n-----BEGIN OPENSSH PRIVATE KEY-----\nAAAA\n-----END OPENSSH PRIVATE KEY-----",
    );
    for (const secret of ["pw123", "abcdefgh12345", "xyz", "AAAA"])
      expect(text).not.toContain(secret);
  });
});

describe("build-data-platform skill", () => {
  it("is offered in the catalogue and can be read", () => {
    expect(listSkills().map(({ id }) => id)).toContain("build-data-platform");
    const skill = readSkill("build-data-platform");
    expect(skill?.instructions).toContain("Restore the backup");
    expect(skill?.instructions).toContain(
      "Never\ndescribe an operation as done",
    );
  });
});

describe("long tasks", () => {
  const long = (over: object = {}) =>
    sessionSchema.parse({
      taskId: "t",
      token: "secret",
      prompt: "Go",
      ...over,
    });

  it("goes on in the same conversation, from its own notes", async () => {
    const { context } = harness();
    const seen: { messages: number; sent: string }[] = [];
    const turns = runtime(
      async ({ conversation, session, onText, onCost, onUsage }) => {
        seen.push({
          messages: conversation.messages.length,
          sent: conversation.messages.at(-2)?.text ?? "",
        });
        if (seen.length === 1) session?.notes("GSC fails in gsc.py line 55");
        else
          session?.end({
            kind: "finish",
            status: "done",
            summary: "Fixed",
            evidence: ["dbt build passed"],
            notChecked: [],
          });
        onUsage?.(1_000);
        onCost?.(0.4);
        onText("ok");
      },
    );

    const first = await runStep(context, turns, long(), true);
    expect(first.session).toBeUndefined();
    expect(first.notes).toBe("GSC fails in gsc.py line 55");
    expect(first.usage).toEqual({ tokens: 1_000, costUsd: 0.4 });

    const second = await runStep(
      context,
      turns,
      long({ prompt: "Continue." }),
      true,
    );
    expect(second.session).toMatchObject({ kind: "finish", status: "done" });
    expect(seen[1]?.messages).toBe(4);
    expect(seen[1]?.sent).toContain("Continue.");
    expect(seen[1]?.sent).toContain("GSC fails in gsc.py line 55");
  });

  it("hands each plan to the task as it changes, before the run's result", async () => {
    const { context } = harness();
    const reported: unknown[] = [];
    const withTasks = {
      ...context,
      plugins: {
        ...context.plugins,
        executeAction: async (
          plugin: string,
          action: string,
          input: unknown,
        ) => {
          await Bun.sleep(5);
          reported.push({ plugin, action, input });
          return {};
        },
      },
    } as unknown as PluginContext<Config>;
    const plan = [{ step: "Find the cause", status: "in_progress" as const }];
    const turns = runtime(async ({ session, onText }) => {
      session?.progress?.({ plan, update: "Reading the failed runs." });
      onText("ok");
    });
    await runStep(withTasks, turns, long(), true);
    expect(reported).toEqual([
      {
        plugin: withTasks.config.tasks.plugin,
        action: "task-progress",
        input: {
          taskId: "t",
          token: "secret",
          plan,
          update: "Reading the failed runs.",
        },
      },
    ]);
  });

  it("goes on when the task plugin cannot take the plan", async () => {
    const { context } = harness();
    const failing = {
      ...context,
      plugins: {
        ...context.plugins,
        executeAction: async () => {
          throw new Error("Unknown action");
        },
      },
    } as unknown as PluginContext<Config>;
    const turns = runtime(async ({ session, onText }) => {
      session?.progress?.({ plan: [{ step: "One", status: "pending" }] });
      onText("ok");
    });
    expect((await runStep(failing, turns, long(), true)).status).toBe(
      "completed",
    );
  });

  it("keeps each task's conversation apart and out of the chat history", async () => {
    const { context } = harness();
    const lengths: number[] = [];
    const turns = runtime(async ({ conversation, onText }) => {
      lengths.push(conversation.messages.length);
      onText("ok");
    });
    await runStep(context, turns, long({ taskId: "a" }), true);
    await runStep(context, turns, long({ taskId: "b" }), true);
    expect(lengths).toEqual([2, 2]);
    expect(await history(context)).toEqual([]);
  });

  it("is told when it has spent what it may", async () => {
    const { context } = harness();
    const turns = runtime(async ({ session, onText }) => {
      session?.end({ kind: "limit", limit: "cost" });
      onText("stopped");
    });
    const result = await runStep(context, turns, long({ maxCostUsd: 2 }), true);
    expect(result.session).toEqual({ kind: "limit", limit: "cost" });
  });
});
