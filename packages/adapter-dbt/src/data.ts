/*
 * One view of a dbt project for the pages, however it is connected: its files
 * (local, or uploaded by CI), or what dbt Cloud kept for its runs.
 */
import { stat } from "node:fs/promises";
import { join } from "node:path";
import type {
  BlobStore,
  ResourceRuntimeContext,
} from "@northgraindata/dsui-adapter-sdk";
import {
  type ArtifactName,
  type ArtifactSource,
  artifactSource,
  describesExecution,
  pushedArtifactKey,
  readArtifact,
} from "./artifacts.js";
import type { DbtCloudClient, DbtCloudRun } from "./client.js";
import type { DbtContext } from "./context.js";
import {
  type Freshness,
  type Invocation,
  type Project,
  parseFreshness,
  parseInvocation,
  parseProject,
  type Result,
} from "./project.js";
import { archiveRun } from "./run-history.js";

export type RunStatus =
  | "queued"
  | "starting"
  | "running"
  | "success"
  | "error"
  | "cancelled";

export interface Run extends Omit<Invocation, "status"> {
  status: RunStatus;
  /** Who or what started it. */
  cause: string;
  jobId: string;
  /** Whether its node results were read. */
  detailed: boolean;
}

export interface ProjectData {
  /** Absent until a manifest exists. */
  project?: Project;
  /** Newest first. */
  runs: Run[];
  freshness: Freshness[];
}

/** Runs whose results are read; older ones keep only their summary. */
export const DETAILED_RUNS = 20;

type Context = DbtContext & ResourceRuntimeContext;

const newestFirst = (a: Run, b: Run) => b.startedAt.localeCompare(a.startedAt);

/** One parsed value per source version, so a large manifest is read once. */
function remember<T>() {
  const kept = new Map<string, { version: string; value: Promise<T> }>();
  return (key: string, version: string, read: () => Promise<T>): Promise<T> => {
    const found = kept.get(key);
    if (found?.version === version) return found.value;
    const value = read();
    kept.set(key, { version, value });
    // A failed read is tried again.
    value.catch(() => kept.delete(key));
    // Only the newest entries are worth their memory.
    for (const old of [...kept.keys()].slice(0, -64)) kept.delete(old);
    return value;
  };
}

const projects = remember<Project | undefined>();
const histories = remember<Run | undefined>();
const cloudFiles = remember<Record<string, unknown> | undefined>();

async function versionOf(
  source: ArtifactSource,
  name: ArtifactName,
): Promise<string> {
  if (source.method === "push") {
    const key = pushedArtifactKey(name);
    const found = (await source.blobs.list(key)).find(
      (blob) => blob.key === key,
    );
    return found ? `${found.updatedAt}:${found.size}` : "";
  }
  const path = join(source.projectPath, source.targetPath ?? "target", name);
  try {
    const found = await stat(path);
    return `${found.mtimeMs}:${found.size}`;
  } catch {
    return "";
  }
}

const invocationRun = (data: Record<string, unknown>, cause: string): Run => ({
  ...parseInvocation(data),
  cause,
  jobId: "",
  detailed: true,
});

/** The runs kept as `runs/<id>/run_results.json`, newest first. */
async function archivedRuns(
  blobs: BlobStore,
  scope: string,
  cause: string,
): Promise<Run[]> {
  const newest = [...(await blobs.list("runs/"))]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, DETAILED_RUNS);
  const read = await Promise.all(
    newest.map((blob) =>
      histories(`${scope}:${blob.key}`, blob.updatedAt, async () => {
        const bytes = await blobs.get(blob.key);
        if (!bytes) return undefined;
        try {
          return invocationRun(
            JSON.parse(new TextDecoder().decode(bytes)),
            cause,
          );
        } catch {
          // A file that is not valid JSON is not a run.
          return undefined;
        }
      }),
    ),
  );
  return read.filter((run): run is Run => run !== undefined);
}

/** A local project, or the files CI uploaded. */
async function fileData(ctx: Context): Promise<ProjectData> {
  const source = artifactSource(ctx);
  const scope = ctx.config.method === "local" ? ctx.config.projectPath : "push";
  const [manifestVersion, catalogVersion] = await Promise.all([
    versionOf(source, "manifest.json"),
    versionOf(source, "catalog.json"),
  ]);
  const project = await projects(
    scope,
    `${manifestVersion}|${catalogVersion}`,
    async () => {
      const [manifest, catalog] = await Promise.all([
        readArtifact(source, "manifest.json"),
        readArtifact(source, "catalog.json"),
      ]);
      if (manifest.warning)
        throw new Error(`manifest.json cannot be read: ${manifest.warning}`);
      return manifest.data
        ? parseProject(manifest.data, catalog.data)
        : undefined;
    },
  );
  const cause =
    ctx.config.method === "push" ? "Pushed from CI" : "Run on the host";
  const runs = await archivedRuns(ctx.blobs, scope, cause);
  if (ctx.config.method === "local") {
    // A run made in a terminal is only in the target directory.
    const latest = await readArtifact(source, "run_results.json");
    if (latest.data && describesExecution(latest.data)) {
      const run = invocationRun(latest.data, "Run on the host");
      if (!runs.some((known) => known.id === run.id)) {
        runs.push(run);
        // The next command replaces the file, so it is kept now.
        await archiveRun(
          ctx.blobs,
          latest.data,
          new TextEncoder().encode(JSON.stringify(latest.data)),
        );
      }
    }
  }
  const sources = await readArtifact(source, "sources.json");
  return {
    project,
    runs: runs.sort(newestFirst),
    freshness: sources.data ? parseFreshness(sources.data) : [],
  };
}

const FINISHED = new Set(["success", "error"]);

const secondsBetween = (from?: string, to?: string) => {
  const seconds = (Date.parse(to ?? "") - Date.parse(from ?? "")) / 1000;
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : 0;
};

/** A finished run never changes, so its files are read once. */
const cloudArtifact = (
  cloud: DbtCloudClient,
  scope: string,
  runId: string,
  name: ArtifactName,
) =>
  cloudFiles(`${scope}:${runId}:${name}`, runId, () =>
    cloud.getArtifact(runId, name),
  );

const cloudSummary = (run: DbtCloudRun): Run => ({
  id: run.id,
  command: "",
  select: "",
  target: "",
  threads: 0,
  status: (run.status as RunStatus | undefined) ?? "queued",
  startedAt: run.started_at ?? "",
  seconds: secondsBetween(run.started_at, run.finished_at),
  fullRefresh: false,
  dbtVersion: "",
  results: [],
  cause: run.cause ?? "",
  jobId: run.job_id,
  detailed: false,
});

/** How many successful runs are asked for the files that describe the project. */
const MANIFEST_TRIES = 5;

async function cloudData(
  cloud: DbtCloudClient,
  scope: string,
): Promise<ProjectData> {
  const listed = (await cloud.listRuns()).map(cloudSummary);
  const finished = listed
    .filter((run) => FINISHED.has(run.status))
    .slice(0, DETAILED_RUNS);
  const results = new Map(
    await Promise.all(
      finished.map(async (run) => {
        const data = await cloudArtifact(
          cloud,
          scope,
          run.id,
          "run_results.json",
        );
        return [
          run.id,
          data && describesExecution(data) ? parseInvocation(data) : undefined,
        ] as const;
      }),
    ),
  );
  const runs = listed.map((run): Run => {
    const found = results.get(run.id);
    return found
      ? {
          ...run,
          ...found,
          id: run.id,
          status: run.status,
          startedAt: run.startedAt || found.startedAt,
          seconds: run.seconds || found.seconds,
          detailed: true,
        }
      : run;
  });
  let project: Project | undefined;
  for (const run of finished
    .filter((item) => item.status === "success")
    .slice(0, MANIFEST_TRIES)) {
    const manifest = await cloudArtifact(cloud, scope, run.id, "manifest.json");
    if (!manifest) continue;
    const catalog = await cloudArtifact(cloud, scope, run.id, "catalog.json");
    project = parseProject(manifest, catalog);
    break;
  }
  // Only a freshness job writes sources.json; the newest one that has it wins.
  let freshness: Freshness[] = [];
  for (const run of finished) {
    if (results.get(run.id)) continue;
    const data = await cloudArtifact(cloud, scope, run.id, "sources.json");
    if (!data) continue;
    freshness = parseFreshness(data);
    break;
  }
  return { project, runs, freshness };
}

export async function loadProject(ctx: Context): Promise<ProjectData> {
  if (ctx.config.method === "cloud") {
    if (!ctx.cloud) throw new Error("dbt Cloud is not configured");
    return cloudData(
      ctx.cloud,
      `${ctx.config.baseUrl}:${ctx.config.accountId}`,
    );
  }
  return fileData(ctx);
}

/** The newest result of a node, and the run it came from. */
export interface Latest {
  run: Run;
  result: Result;
}

/** A run whose results say how nodes did; compiling them does not. */
export const counts = (run: Run) =>
  run.command !== "compile" && run.status !== "cancelled";

export function latestResults(runs: readonly Run[]): Map<string, Latest> {
  const latest = new Map<string, Latest>();
  for (const run of runs) {
    if (!counts(run)) continue;
    for (const result of run.results)
      if (!latest.has(result.node)) latest.set(result.node, { run, result });
  }
  return latest;
}

/** A node's results over the newest runs that had it, newest first. */
export function historyOf(
  runs: readonly Run[],
  node: string,
  most = 20,
): Latest[] {
  const found: Latest[] = [];
  for (const run of runs) {
    if (found.length >= most) break;
    if (!counts(run)) continue;
    const result = run.results.find((item) => item.node === node);
    if (result) found.push({ run, result });
  }
  return found;
}

export const isBroken = (result: Result) =>
  result.status === "error" || result.status === "fail";

/** The line of a message that says what is wrong, not the heading above it. */
export function causeOf(message: string): string {
  const lines = message
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    lines.find((line) =>
      /invalid|denied|exceeded|does not exist|not found|got \d+ result/i.test(
        line,
      ),
    ) ??
    lines[1] ??
    lines[0] ??
    ""
  );
}
