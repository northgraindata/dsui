import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  defineAction,
  definePlugin,
  type PluginContext,
  z,
} from "@northgraindata/dsui-plugin-sdk";
import { createRuntime } from "../src/app";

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
      authenticate: () => ({ id: "tester", role: "owner" }),
      resolvePrincipal: () => null,
    });
    // Like team-based access: only owners and admins see services without a team.
    registry.authorization({
      authorize: ({ principal, resource }) =>
        resource?.type !== "service" ||
        principal.role === "owner" ||
        principal.role === "admin",
    });
  },
});

const target = definePlugin({
  metadata: { id: "target", name: "Target", version: "1.0.0", apiVersion: 1 },
  configSchema: z.object({}),
  setup(registry) {
    registry.action(
      defineAction({
        id: "change",
        input: z.object({}),
        permission: "execute",
        run: () => ({ changed: true }),
      }),
    );
  },
});

async function withBot(
  authentication: boolean,
  check: (context: PluginContext) => Promise<void>,
) {
  const root = await mkdtemp(join(tmpdir(), "dsui-plugin-run-as-"));
  let captured: PluginContext | undefined;
  const bot = definePlugin({
    metadata: { id: "bot", name: "Bot", version: "1.0.0", apiVersion: 1 },
    configSchema: z.object({}),
    setup: () => undefined,
    start(context) {
      captured = context;
    },
  });
  const modules = new Map([
    ["security-test", security],
    ["target-test", target],
    ["bot-test", bot],
  ]);
  const runtime = createRuntime({
    dataDir: join(root, "state"),
    config: {
      services: [],
      plugins: {
        ...(authentication
          ? {
              security: {
                package: "security-test",
                enabled: true,
                critical: true,
                config: {},
              },
            }
          : {}),
        target: { package: "target-test", enabled: true, config: {} },
        bot: { package: "bot-test", enabled: true, config: {} },
      },
    },
    pluginModuleLoader: async (specifier) => ({
      default: modules.get(specifier),
    }),
  });
  try {
    await runtime.refreshConfig();
    if (!captured) throw new Error("The bot plugin did not start");
    await check(captured);
  } finally {
    await runtime.close();
    await rm(root, { recursive: true, force: true });
  }
}

const change = (context: PluginContext) =>
  context.plugins.executeAction("target", "change", {});

test("runAs applies the chosen role's permissions outside a request", async () => {
  await withBot(true, async (context) => {
    const runAs = context.access.runAs;
    if (!runAs) throw new Error("runAs is missing");
    await expect(runAs("viewer", () => change(context))).rejects.toMatchObject({
      status: 403,
    });
    expect(await runAs("operator", () => change(context))).toEqual({
      changed: true,
    });
    expect(
      await runAs("viewer", async () => context.access.principal?.()),
    ).toEqual({
      id: "plugin:bot:bot:viewer",
      role: "viewer",
      attributes: { delegated: true },
    });
  });
});

test("the chosen role, not team membership, decides what a bot reaches", async () => {
  await withBot(true, async (context) => {
    const { runAs, require: requireAccess, requirePrincipal } = context.access;
    if (!(runAs && requirePrincipal)) throw new Error("capability is missing");
    await runAs("viewer", () => requireAccess("db", "inspect"));
    await expect(
      runAs("viewer", () => requireAccess("db", "execute")),
    ).rejects.toMatchObject({ status: 403 });
    // A job it starts, such as a code fix, checks the same identity later.
    const bot = await runAs("operator", async () =>
      context.access.principal?.(),
    );
    if (!bot) throw new Error("no principal");
    await requirePrincipal(bot.id, "db", "execute");
    await expect(
      requirePrincipal(bot.id, "db", "manage"),
    ).rejects.toMatchObject({ status: 403 });
  });
});

test("runAs has full access when there is no authentication plugin", async () => {
  await withBot(false, async (context) => {
    const runAs = context.access.runAs;
    if (!runAs) throw new Error("runAs is missing");
    expect(await runAs("viewer", () => change(context))).toEqual({
      changed: true,
    });
    // The same id as the person at the keyboard, so only the mark tells them apart.
    expect(
      await runAs("viewer", async () => context.access.principal?.()),
    ).toEqual({
      id: "local",
      role: "owner",
      attributes: { delegated: true },
    });
  });
});
