import { stat } from "node:fs/promises";
import { join } from "node:path";
import {
  defineResource,
  poll,
  type ResourceRuntimeContext,
  z,
} from "@northgraindata/dsui-adapter-sdk";
import {
  type ArtifactName,
  artifactNames,
  artifactSource,
  pushedArtifactKey,
  readArtifact,
} from "../artifacts.js";
import type { DbtContext } from "../context.js";
import { loadProject } from "../data.js";
import {
  artifactHeader,
  artifactRows,
  artifactSummary,
  excerptOf,
  type ReadArtifact,
} from "../views/artifacts.js";
import { viewOf } from "../views/index.js";

type Context = DbtContext & ResourceRuntimeContext;

/** The newest successful run's files stand for a dbt Cloud project. */
async function cloudFile(
  ctx: Context,
  name: ArtifactName,
): Promise<ReadArtifact> {
  const cloud = ctx.cloud;
  const runs = cloud
    ? (await cloud.listRuns()).filter((run) => run.status === "success")
    : [];
  for (const run of runs.slice(0, 5)) {
    const data = await cloud?.getArtifact(run.id, name);
    if (!data) continue;
    const metadata = data.metadata as Record<string, unknown> | undefined;
    return {
      name,
      path: `run:${run.id}`,
      present: true,
      schemaVersion:
        typeof metadata?.dbt_schema_version === "string"
          ? metadata.dbt_schema_version
          : undefined,
      data,
      bytes: Buffer.byteLength(JSON.stringify(data)),
      origin: `From run ${run.id}`,
    };
  }
  return { name, path: name, present: false, bytes: 0, origin: "" };
}

export async function fileOf(
  ctx: Context,
  name: ArtifactName,
): Promise<ReadArtifact> {
  if (ctx.config.method === "cloud") return cloudFile(ctx, name);
  const source = artifactSource(ctx);
  const read = await readArtifact(source, name);
  let bytes = 0;
  if (read.present) {
    if (source.method === "push") {
      const key = pushedArtifactKey(name);
      bytes =
        (await source.blobs.list(key)).find((blob) => blob.key === key)?.size ??
        0;
    } else
      bytes = (
        await stat(
          join(source.projectPath, source.targetPath ?? "target", name),
        )
      ).size;
  }
  return {
    ...read,
    bytes,
    origin: source.method === "push" ? "Pushed by CI" : `target/${name}`,
  };
}

const allFiles = (ctx: Context) =>
  Promise.all(artifactNames.map((name) => fileOf(ctx, name)));

const input = z.object({ name: z.enum(artifactNames) });

const archivedKey = (runId: string) => `runs/${runId}/run_results.json`;

const isArtifactName = (name: string): name is ArtifactName =>
  (artifactNames as readonly string[]).includes(name);

/**
 * The files one run left. dbt Cloud keeps them with the run; DSUI keeps only
 * the results of a local or pushed one.
 */
export const runFiles = defineResource({
  id: "run-files",
  input: z.object({ id: z.string() }),
  query: async ({ id }, ctx: Context) => {
    if (ctx.config.method === "cloud")
      return ((await ctx.cloud?.listArtifacts(id)) ?? [])
        .map((file) => file.name)
        .filter(isArtifactName)
        .map((name) => ({ name, runId: id, note: `Kept by run ${id}` }));
    const key = archivedKey(id);
    const kept = (await ctx.blobs.list(key)).some((blob) => blob.key === key);
    return kept
      ? [
          {
            name: "run_results.json",
            runId: id,
            note: "This run's results, as dbt wrote them",
          },
        ]
      : [];
  },
});

export const artifactList = defineResource({
  id: "artifact-list",
  query: async (_: undefined, ctx: Context) =>
    artifactRows(await allFiles(ctx)),
  refresh: poll("30s"),
});

export const artifactHeaderResource = defineResource({
  id: "artifact-header",
  input,
  query: async ({ name }, ctx: Context) => [
    artifactHeader(await allFiles(ctx), name),
  ],
});

export const artifactSummaryResource = defineResource({
  id: "artifact-summary",
  input,
  query: async ({ name }, ctx: Context) =>
    artifactSummary(viewOf(await loadProject(ctx)), name),
});

export const artifactExcerptResource = defineResource({
  id: "artifact-excerpt",
  input,
  query: async ({ name }, ctx: Context) => {
    const file = await fileOf(ctx, name);
    return [
      {
        json: file.data
          ? excerptOf(JSON.stringify(file.data, null, 2))
          : (file.warning ?? "The file is not there."),
      },
    ];
  },
});

/** A download passes through an action result, so it stays this small. */
const MAX_DOWNLOAD_BYTES = 24 * 1024 * 1024;

async function runFile(
  ctx: Context,
  name: ArtifactName,
  runId: string,
): Promise<{ data?: Record<string, unknown>; warning?: string }> {
  if (ctx.config.method === "cloud")
    return { data: await ctx.cloud?.getArtifact(runId, name) };
  if (name !== "run_results.json")
    return { warning: "DSUI keeps only a run's results." };
  const bytes = await ctx.blobs.get(archivedKey(runId));
  return {
    data: bytes ? JSON.parse(new TextDecoder().decode(bytes)) : undefined,
  };
}

export async function artifactDownload(
  ctx: Context,
  name: ArtifactName,
  /** One run's copy rather than the latest. */
  runId?: string,
) {
  const file = runId
    ? await runFile(ctx, name, runId)
    : await fileOf(ctx, name);
  if (!file.data)
    throw new Error(file.warning ?? `${name} is not there to download.`);
  const bytes = Buffer.from(JSON.stringify(file.data));
  if (bytes.byteLength > MAX_DOWNLOAD_BYTES)
    throw new Error(
      `${name} is larger than 24 MB. Take it from the project or the run.`,
    );
  return { filename: name, base64: bytes.toString("base64") };
}
