import { describe, expect, it, test } from "bun:test";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { type Config, configSchema } from "./model";
import { ruleInstructions, standingSkills } from "./plugin-skills";
import { executeTool, toolInputSchemas } from "./tools";

function harness() {
  const permissions: string[] = [];
  const calls: unknown[][] = [];
  const service = {
    id: "svc-1",
    name: "Example",
    iconUrl: `data:image/webp;base64,${"A".repeat(9000)}`,
  };
  const context = {
    config: configSchema.parse({}),
    access: {
      require: async (id: string, permission: string) => {
        permissions.push(`${id}:${permission}`);
      },
    },
    services: {
      list: async () => ({ items: [service] }),
      get: async () => service,
      listResources: async () => [
        { id: "arbitrary-resource", inputSchema: { type: "array" } },
      ],
      listActions: async () => [
        { id: "arbitrary-action", inputSchema: { type: "string" } },
      ],
      queryResource: async (...args: unknown[]) => {
        calls.push(args);
        return { ok: true };
      },
      executeAction: async (...args: unknown[]) => {
        calls.push(args);
        return { changed: true };
      },
      probe: async () => null,
    },
    plugins: {
      list: async () => [
        {
          id: "capability-plugin",
          name: "Capability plugin",
          version: "1.0.0",
          status: "ready",
          iconUrl: `data:image/webp;base64,${"A".repeat(9000)}`,
        },
      ],
      listResources: async () => [
        { id: "plugin-resource", inputSchema: { type: "object" } },
      ],
      listActions: async () => [
        {
          id: "plugin-action",
          permission: "execute",
          inputSchema: { type: "object" },
        },
      ],
      queryResource: async (...args: unknown[]) => {
        calls.push(args);
        return { plugin: true };
      },
      executeAction: async (...args: unknown[]) => {
        calls.push(args);
        return { changed: true };
      },
    },
    events: { read: async () => ({ items: [], cursor: "", hasMore: false }) },
  } as unknown as PluginContext<Config>;
  return { context, calls, permissions };
}

describe("generic service tools", () => {
  it("discovers declared resources and actions without provider-specific knowledge", async () => {
    const { context } = harness();
    const resources = await executeTool(context, [], "list_resources", {
      serviceId: "svc-1",
    });
    const actions = await executeTool(context, [], "list_actions", {
      serviceId: "svc-1",
    });
    expect(resources).toMatchObject({
      resources: [{ id: "arbitrary-resource", inputSchema: { type: "array" } }],
    });
    expect(actions).toMatchObject({
      actions: [{ id: "arbitrary-action", inputSchema: { type: "string" } }],
    });
  });

  it("passes arbitrary JSON resource input through the generic query contract", async () => {
    const { context, calls } = harness();
    await executeTool(context, [], "query_resource", {
      serviceId: "svc-1",
      resourceId: "arbitrary-resource",
      input: ["x", 4, { nested: true }],
    });
    expect(calls).toEqual([
      ["svc-1", "arbitrary-resource", ["x", 4, { nested: true }]],
    ]);
  });

  it("requires execute permission before dispatching the declared action", async () => {
    const { context, calls, permissions } = harness();
    const controller = new AbortController();
    await executeTool(
      context,
      [],
      "execute_action",
      {
        serviceId: "svc-1",
        actionId: "arbitrary-action",
        input: "confirm",
      },
      controller.signal,
    );
    expect(permissions).toContain("svc-1:execute");
    expect(calls).toEqual([
      ["svc-1", "arbitrary-action", "confirm", { signal: controller.signal }],
    ]);
  });
});

describe("service list", () => {
  it("leaves out adapter icons, which only make the list too long", async () => {
    const { context } = harness();
    const listed = (await executeTool(context, [], "list_services", {})) as {
      items: object[];
    };
    expect(listed.items).toEqual([{ id: "svc-1", name: "Example" }]);
  });
});

describe("generic plugin tools", () => {
  it("discovers plugins and their declared resources and actions", async () => {
    const { context } = harness();
    expect(await executeTool(context, [], "list_plugins", {})).toMatchObject({
      plugins: [{ id: "capability-plugin" }],
    });
    const listed = (await executeTool(context, [], "list_plugins", {})) as {
      plugins: object[];
    };
    expect(listed.plugins.every((plugin) => !("iconUrl" in plugin))).toBe(true);
    expect(
      await executeTool(context, [], "list_plugin_resources", {
        pluginId: "capability-plugin",
      }),
    ).toMatchObject({ resources: [{ id: "plugin-resource" }] });
    expect(
      await executeTool(context, [], "list_plugin_actions", {
        pluginId: "capability-plugin",
      }),
    ).toMatchObject({
      actions: [{ id: "plugin-action", permission: "execute" }],
    });
  });

  it("dispatches plugin resources and actions through host operations", async () => {
    const { context, calls } = harness();
    await executeTool(context, [], "query_plugin_resource", {
      pluginId: "capability-plugin",
      resourceId: "plugin-resource",
      input: { arbitrary: [1, "x"] },
    });
    await executeTool(context, [], "execute_plugin_action", {
      pluginId: "capability-plugin",
      actionId: "plugin-action",
      input: { arbitrary: { nested: true } },
    });
    expect(calls).toEqual([
      ["capability-plugin", "plugin-resource", { arbitrary: [1, "x"] }],
      [
        "capability-plugin",
        "plugin-action",
        { arbitrary: { nested: true } },
        undefined,
      ],
    ]);
  });

  it("surfaces verified navigation from an action result", async () => {
    const { context } = harness();
    (context.services as { executeAction: unknown }).executeAction =
      async () => ({
        id: "d1",
        navigation: [
          { label: "Open", path: "/dashboards/d1" },
          { label: "Escape", path: "//evil.example" },
        ],
      });
    const result = (await executeTool(context, [], "execute_action", {
      serviceId: "svc-1",
      actionId: "arbitrary-action",
      input: {},
    })) as { navigation?: { label: string; path: string; href: string }[] };
    expect(result.navigation).toEqual([
      {
        label: "Open",
        path: "/dashboards/d1",
        href: "/services/svc-1/dashboards/d1",
      },
    ]);
  });
});

describe("skills offered by plugins", () => {
  const offered = {
    skills: [
      {
        id: "maintain",
        title: "Maintain",
        description: "Check a project.",
        instructions: "Run the check first.",
      },
    ],
  };
  const withSkills = (answer: unknown) => {
    const { context } = harness();
    const plugins = context.plugins as unknown as Record<string, unknown>;
    plugins.listResources = async () => [{ id: "agent-skills" }];
    plugins.queryResource = async () => answer;
    return context;
  };

  it("lists them beside the built-in guides, named by their plugin", async () => {
    const result = (await executeTool(
      withSkills(offered),
      [],
      "list_skills",
      {},
    )) as { skills: { id: string }[] };
    expect(result.skills.map(({ id }) => id)).toContain(
      "capability-plugin/maintain",
    );
    expect(result.skills.map(({ id }) => id)).toContain("diagnose-health");
  });

  it("reads one by its full id", async () => {
    expect(
      await executeTool(withSkills(offered), [], "read_skill", {
        id: "capability-plugin/maintain",
      }),
    ).toMatchObject({ instructions: "Run the check first." });
  });

  it("skips a plugin whose answer is not a list of guides", async () => {
    const result = (await executeTool(
      withSkills({ skills: [{ id: "Bad Id" }] }),
      [],
      "list_skills",
      {},
    )) as { skills: { id: string }[] };
    expect(result.skills.some(({ id }) => id.includes("/"))).toBe(false);
  });
});

describe("tool input", () => {
  it("reads an object sent as JSON text and leaves other strings alone", () => {
    const parse = (input: unknown) =>
      toolInputSchemas.query_plugin_resource.parse({
        pluginId: "p",
        resourceId: "r",
        input,
      }).input;
    expect(parse('{"serviceId":"shop"}')).toEqual({ serviceId: "shop" });
    expect(parse("{}")).toEqual({});
    expect(parse(undefined)).toEqual({});
    expect(parse("select 1")).toBe("select 1");
    expect(parse("{not json")).toBe("{not json");
  });
});

describe("team rules kept by a plugin", () => {
  const withRules = (rules: string[]) => {
    const { context } = harness();
    const plugins = context.plugins as unknown as Record<string, unknown>;
    plugins.listResources = async () => [{ id: "agent-rules" }];
    plugins.queryResource = async () => ({ rules });
    return context;
  };

  it("puts every rule in front of the agent", async () => {
    const text = await ruleInstructions(
      withRules(["Open a Linear issue for every change."]),
    );
    expect(text).toContain("- Open a Linear issue for every change.");
    expect(text).toContain("capability-plugin add-rule");
  });

  it("says how to add the first one", async () => {
    const text = await ruleInstructions(withRules([]));
    expect(text).toContain("add-rule");
    expect(text).not.toContain("The team's rules");
  });
});

describe("guides a plugin keeps always on", () => {
  test("adds only those, whole", async () => {
    const { context } = harness();
    const plugins = context.plugins as unknown as Record<string, unknown>;
    const guide = { title: "T", description: "D" };
    plugins.listResources = async () => [{ id: "agent-skills" }];
    plugins.queryResource = async () => ({
      skills: [
        { ...guide, id: "a", instructions: "Keep notes.", always: true },
        { ...guide, id: "b", instructions: "Only when asked." },
      ],
    });
    expect(await standingSkills(context)).toBe("\nKeep notes.");
  });
});
