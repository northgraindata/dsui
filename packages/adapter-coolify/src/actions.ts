import { defineAction, z } from "@northgraindata/dsui-adapter-sdk";
import type { CoolifyContext } from "./context.js";

// Neither is `safe`: both change what runs on the owner's server.
const uuid = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

export const deployApplication = defineAction({
  id: "deploy-application",
  description:
    "Queue a deployment of an application. Coolify confirms it queued the work, not that the application is up; read its status afterwards.",
  input: z.object({ uuid, force: z.boolean().default(false) }),
  run: ({ uuid: id, force }, ctx: CoolifyContext) =>
    ctx.client.deploy(id, force),
});

export const restartApplication = defineAction({
  id: "restart-application",
  description:
    "Restart an application. Coolify confirms it queued the restart; read the status afterwards.",
  input: z.object({ uuid }),
  run: ({ uuid: id }, ctx: CoolifyContext) => ctx.client.restart(id),
});
