/// <reference path="../../plugin-ai-agent/src/assets.d.ts" />
/**
 * Who a background task acts as when a task provider and the assistant call
 * each other. The tool protocol itself is covered next to the assistant; here
 * the provider is driven by a real job, with and without authentication.
 */
import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  defineAction,
  defineJob,
  definePlugin,
  defineResource,
  type PluginContext,
  type PluginPrincipal,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import type { AgentRuntime } from "../../plugin-ai-agent/src/agent/agent";
import { createAiAgentPlugin } from "../../plugin-ai-agent/src/plugin";
import { createRuntime } from "../src/app";

type Execute = Parameters<AgentRuntime["turn"]>[0]["execute"];
type StepResult = { status: string; text: string; error?: string };

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const change = {
  pluginId: "target",
  actionId: "change",
  input: {},
  summary: "Change the target in the test",
};

async function host(
  model: (execute: Execute) => Promise<void>,
  { authentication = true } = {},
) {
  const root = await mkdtemp(join(tmpdir(), "dsui-task-identity-"));
  /** Who holds the "db" service. Stands in for team membership. */
  const members = new Set(["alice"]);
  const changedBy: (PluginPrincipal | null | undefined)[] = [];
  const readBy: (PluginPrincipal | null | undefined)[] = [];
  const gatedAs: (PluginPrincipal | null | undefined)[] = [];
  const decided: unknown[] = [];
  let provider: PluginContext | undefined;
  let finish: ((result: StepResult | Error) => void) | undefined;

  const security = definePlugin({
    metadata: {
      id: "security",
      name: "Security",
      version: "1.0.0",
      apiVersion: 1,
      security: true,
    },
    configSchema: z.object({}),
    setup(registry) {
      registry.authentication({
        authenticate: () => ({ id: "alice", role: "owner" }),
        resolvePrincipal: (id) =>
          id === "alice" ? { id, role: "owner" } : null,
      });
      registry.authorization({
        authorize: ({ principal, resource }) =>
          resource?.type !== "service" || members.has(principal.id),
      });
    },
  });

  const target = definePlugin({
    metadata: { id: "target", name: "Target", version: "1.0.0", apiVersion: 1 },
    configSchema: z.object({}),
    setup(registry) {
      // A read needs no approval, so a web answer can call it unattended.
      registry.resource(
        defineResource({
          id: "who",
          input: z.object({}),
          query: (_input, context) => {
            readBy.push(context.access.principal?.());
            return {};
          },
        }),
      );
      registry.action(
        defineAction({
          id: "change",
          input: z.object({}),
          permission: "execute",
          safe: true,
          run: (_input, context) => {
            changedBy.push(context.access.principal?.());
            return {};
          },
        }),
      );
      registry.action(
        defineAction({
          id: "start-step",
          input: z.object({}),
          permission: "inspect",
          safe: true,
          run: (_input, context) =>
            context.plugins.executeAction("ai-agent", "run-step", {
              taskId: "nested",
              token: "nested-token",
              prompt: "Start another step",
            }),
        }),
      );
    },
  });

  const tasks = definePlugin({
    metadata: {
      id: "ai-employees-pro",
      name: "Tasks",
      version: "1.0.0",
      apiVersion: 1,
    },
    configSchema: z.object({}),
    setup(registry) {
      // The provider's gate: the task belongs to alice, whoever runs the step.
      registry.action(
        defineAction({
          id: "task-gate",
          input: z.record(z.unknown()),
          permission: "inspect",
          run: async ({ phase, tool, input }, context) => {
            const owner = authentication ? "alice" : "local";
            if (phase !== "before") return { decision: "allow" };
            // Asked before plugin calls: may the step act for this person?
            if (tool === "verify-principal")
              return (input as { principalId: string }).principalId === owner
                ? { decision: "allow" }
                : { decision: "deny", message: "Not this task's owner." };
            gatedAs.push(context.access.principal?.());
            try {
              await context.access.requirePrincipal?.(owner, "db", "execute");
              return { decision: "allow" };
            } catch {
              return { decision: "deny", message: "Owner lost access" };
            }
          },
        }),
      );
      // Stands for an answer only a person may give, from the panel.
      registry.procedure({
        id: "task-decide",
        permission: "inspect",
        input: z.object({}),
        handler: () => {
          decided.push(true);
          return {};
        },
      });
      registry.job(
        defineJob({
          id: "step",
          inputSchema: z.object({
            run: z.number(),
            maxRole: z.string().optional(),
          }),
          retry: { maxAttempts: 1, backoffMs: 0 },
          run: async ({ input, context }) => {
            try {
              finish?.(
                (await context.plugins.executeAction("ai-agent", "run-step", {
                  taskId: "t1",
                  token: "step-token",
                  prompt: "Do the next step",
                  principalId: authentication ? "alice" : "local",
                  maxRole: (input as { maxRole?: string }).maxRole,
                })) as StepResult,
              );
            } catch (error) {
              finish?.(error as Error);
            }
          },
        }),
      );
    },
    start: (context) => {
      provider = context;
    },
  });

  const agent = createAiAgentPlugin({
    turn: async ({ execute, onText }) => {
      await model(execute);
      onText("Done");
    },
  });

  const modules = new Map(
    Object.entries({ security, target, tasks, agent }).map(([name, plugin]) => [
      `${name}-test`,
      plugin,
    ]),
  );
  const source = (name: string, config: Record<string, unknown> = {}) => ({
    package: `${name}-test`,
    enabled: true,
    config,
  });
  const runtime = createRuntime({
    dataDir: join(root, "state"),
    config: {
      services: [],
      plugins: {
        ...(authentication
          ? { security: { ...source("security"), critical: true } }
          : {}),
        target: source("target"),
        "ai-employees-pro": source("tasks"),
        "ai-agent": source("agent", {
          model: { provider: "openai", id: "test", apiKey: "test-key" },
        }),
      },
    },
    pluginModuleLoader: async (specifier) => ({
      default: modules.get(specifier),
    }),
  });
  cleanups.push(async () => {
    await runtime.close();
    await rm(root, { recursive: true, force: true });
  });
  await runtime.refreshConfig();

  // The host merges a job into an unfinished one with the same input.
  let runs = 0;
  const step = async (input: { maxRole?: string } = {}) => {
    if (!provider) throw new Error("The task provider did not start");
    const done = new Promise<StepResult | Error>((resolve) => {
      finish = resolve;
    });
    await provider.jobs.enqueue("step", { ...input, run: ++runs });
    const result = await done;
    if (result instanceof Error) throw result;
    return result;
  };
  const request = (procedure: string, input: unknown) =>
    runtime.app.request(`/api/v1/plugins/ai-agent/procedures/${procedure}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  return { step, request, members, changedBy, readBy, gatedAs, decided };
}

const delegated = (role: PluginPrincipal["role"]) => ({
  id: `plugin:ai-agent:bot:${role}`,
  role,
  attributes: { delegated: true },
});

test("a step from a job acts as a delegated bot and the gate checks the owner", async () => {
  const app = await host(async (execute) => {
    await execute("execute_plugin_action", change);
  });

  expect((await app.step()).status).toBe("completed");
  expect(app.gatedAs).toEqual([delegated("operator")]);
  expect(app.changedBy).toEqual([delegated("operator")]);

  // The bot is in no team, so only the provider's owner check can stop it.
  app.members.delete("alice");
  expect((await app.step()).status).toBe("completed");
  expect(app.changedBy).toHaveLength(1);
});

test("a task never gets more than its owner's role or the configured one", async () => {
  const app = await host(async (execute) => {
    await execute("execute_plugin_action", change).catch(() => undefined);
  });

  await app.step({ maxRole: "viewer" });
  expect(app.changedBy).toEqual([]);

  await app.step({ maxRole: "admin" });
  expect(app.changedBy).toEqual([delegated("operator")]);
});

test("without authentication only the mark separates a step from the person", async () => {
  const app = await host(
    async (execute) => {
      await execute("query_plugin_resource", {
        pluginId: "target",
        resourceId: "who",
        input: {},
      });
    },
    { authentication: false },
  );
  const local = { id: "local", role: "owner" } as const;

  await app.step();
  expect(app.readBy).toEqual([{ ...local, attributes: { delegated: true } }]);

  const sent = await app.request("send", { message: "Who am I?" });
  expect(sent.status).toBe(200);
  for (let attempt = 0; app.readBy.length < 2 && attempt < 400; attempt++)
    await Bun.sleep(5);
  expect(app.readBy[1]).toEqual(local);
});

test("a step cannot start steps or give a person's answer through other plugins", async () => {
  const refused: string[] = [];
  const app = await host(async (execute) => {
    for (const [pluginId, actionId] of [
      ["target", "start-step"],
      ["ai-employees-pro", "task-decide"],
    ])
      await execute("execute_plugin_action", {
        pluginId,
        actionId,
        input: {},
        summary: "Start a step in the test",
      }).catch((error: Error) => refused.push(error.message));
  });

  expect((await app.step()).status).toBe("completed");
  expect(refused).toEqual([
    "A step cannot be started from inside an answer",
    "Plugin action not found",
  ]);
  expect(app.decided).toEqual([]);
});
