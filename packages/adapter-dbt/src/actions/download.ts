import {
  type ActionRuntimeContext,
  defineAction,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import { artifactNames } from "../artifacts.js";
import type { DbtContext } from "../context.js";
import { artifactDownload } from "../resources/files.js";

type Context = DbtContext & ActionRuntimeContext;

export const downloadArtifact = defineAction({
  id: "download-artifact",
  safe: true,
  input: z.object({
    name: z.enum(artifactNames),
    runId: z.string().min(1).optional(),
  }),
  run: ({ name, runId }, ctx: Context) =>
    artifactDownload(ctx as Context & ResourceRuntimeContext, name, runId),
});
