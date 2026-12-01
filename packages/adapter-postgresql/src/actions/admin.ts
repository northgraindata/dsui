import {
  type ActionRuntimeContext,
  defineAction,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import type { PostgreSQLContext } from "../context.js";
import { overviewIssues } from "../resources/overview.js";
import {
  extensionsPageItems,
  replicationSlots,
  settingsPageItems,
} from "../resources/server.js";

const nameInput = z.object({ name: z.string().min(1) });

export const dropSlot = defineAction({
  id: "drop-slot",
  input: nameInput,
  run: async ({ name }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    await ctx.client.q.dropSlot(name);
    ctx.invalidate(replicationSlots);
    ctx.invalidate(overviewIssues);
    return { name };
  },
});

export const createExtension = defineAction({
  id: "create-extension",
  input: nameInput,
  run: async ({ name }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    await ctx.client.q.createExtension(name);
    ctx.invalidate(extensionsPageItems);
    return { name };
  },
});

export const dropExtension = defineAction({
  id: "drop-extension",
  input: nameInput,
  run: async ({ name }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    await ctx.client.q.dropExtension(name);
    ctx.invalidate(extensionsPageItems);
    return { name };
  },
});

export const setSetting = defineAction({
  id: "set-setting",
  input: z.object({
    name: z.string().min(1),
    value: z.string(),
  }),
  run: async (
    { name, value },
    ctx: PostgreSQLContext & ActionRuntimeContext,
  ) => {
    await ctx.client.q.setSetting(name, value);
    ctx.invalidate(settingsPageItems);
    return { name, value };
  },
});

export const resetSetting = defineAction({
  id: "reset-setting",
  input: nameInput,
  run: async ({ name }, ctx: PostgreSQLContext & ActionRuntimeContext) => {
    await ctx.client.q.resetSetting(name);
    ctx.invalidate(settingsPageItems);
    return { name };
  },
});
