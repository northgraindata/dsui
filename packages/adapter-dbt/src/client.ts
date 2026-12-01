import { z } from "@northgraindata/dsui-adapter-sdk";
import type { DbtCloudConfig } from "./context.js";

/*
 * The shapes below follow dbt's published API specification. The API may send
 * null for what a record does not have, and numbers for states and statuses,
 * which the rest of the adapter reads as words.
 */
const text = z
  .string()
  .nullish()
  .transform((value) => value ?? undefined);

/** 1 means an entity is active and 2 that it is deleted. */
const state = z
  .number()
  .nullish()
  .transform((value) =>
    value === 1 ? "active" : value === 2 ? "deleted" : undefined,
  );

const runStatuses: Record<number, string> = {
  1: "queued",
  2: "starting",
  3: "running",
  10: "success",
  20: "error",
  30: "cancelled",
};

const accountSchema = z.object({
  id: z.coerce.string(),
  name: text,
  state,
});
const accountResponseSchema = z.object({ data: accountSchema });
const projectSchema = z
  .object({
    id: z.coerce.string(),
    name: z.string().min(1),
    account_id: z.coerce.string().optional(),
    state,
    repository: z.object({ remote_url: text }).nullish(),
  })
  .transform(({ repository, ...project }) => ({
    ...project,
    repository: repository?.remote_url,
  }));
const jobSchema = z
  .object({
    id: z.coerce.string(),
    name: z.string().min(1),
    project_id: z.coerce.string(),
    description: text,
    schedule: z.object({ cron: text }).nullish(),
    state,
  })
  .transform(({ schedule, ...job }) => ({ ...job, schedule: schedule?.cron }));
const runSchema = z
  .object({
    id: z.coerce.string(),
    job_id: z.coerce.string().nullish(),
    job_definition_id: z.coerce.string().nullish(),
    status: z.number().nullish(),
    status_humanized: text,
    trigger: z.object({ cause: text }).nullish(),
    started_at: text,
    finished_at: text,
    run_steps: z
      .array(z.object({ index: z.number(), name: z.string(), logs: text }))
      .nullish(),
  })
  .transform((run) => ({
    id: run.id,
    job_id: run.job_id ?? run.job_definition_id ?? "",
    // A status added later keeps dbt's own name for it.
    status:
      run.status == null
        ? undefined
        : (runStatuses[run.status] ?? run.status_humanized?.toLowerCase()),
    cause: run.trigger?.cause,
    started_at: run.started_at,
    finished_at: run.finished_at,
    steps: run.run_steps ?? [],
  }));
const projectCollectionSchema = z.object({ data: z.array(projectSchema) });
const jobCollectionSchema = z.object({ data: z.array(jobSchema) });
/** The list of a run's artifacts is a list of their paths. */
const artifactCollectionSchema = z.object({
  data: z.array(
    z
      .string()
      .min(1)
      .transform((name) => ({ name })),
  ),
});

export type DbtCloudAccount = z.output<typeof accountSchema>;
export type DbtCloudProject = z.output<typeof projectSchema>;
export type DbtCloudJob = z.output<typeof jobSchema>;
export type DbtCloudRun = Omit<z.output<typeof runSchema>, "steps">;
export type DbtCloudArtifact = { name: string };

export interface DbtCloudClient {
  getAccount(signal?: AbortSignal): Promise<DbtCloudAccount>;
  listProjects(signal?: AbortSignal): Promise<DbtCloudProject[]>;
  listJobs(signal?: AbortSignal): Promise<DbtCloudJob[]>;
  triggerJob(
    jobId: string,
    input: { cause: string; stepsOverride?: string[] },
    signal?: AbortSignal,
  ): Promise<DbtCloudRun>;
  listRuns(signal?: AbortSignal, limit?: number): Promise<DbtCloudRun[]>;
  getRun(runId: string, signal?: AbortSignal): Promise<DbtCloudRun>;
  getRunLogs(runId: string, signal?: AbortSignal): Promise<string>;
  listArtifacts(
    runId: string,
    signal?: AbortSignal,
  ): Promise<DbtCloudArtifact[]>;
  cancelRun(runId: string, signal?: AbortSignal): Promise<DbtCloudRun>;
  /** Reruns a job's latest run from where it failed. */
  retryJob(jobId: string, signal?: AbortSignal): Promise<DbtCloudRun>;
  /** One JSON artifact a run kept, or undefined when it kept none. */
  getArtifact(
    runId: string,
    path: string,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown> | undefined>;
}

export class DbtCloudRequestError extends Error {
  readonly status: number;
  readonly endpoint: string;

  constructor(status: number, endpoint: string, detail?: string) {
    super(`dbt Cloud request failed (${status})${detail ? `: ${detail}` : ""}`);
    this.name = "DbtCloudRequestError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

export function createDbtCloudClient(config: DbtCloudConfig): DbtCloudClient {
  const pageSize = 100;
  const maxPages = 20;
  /** Run history grows without end, so only its newest part is read. */
  const maxRuns = 500;

  async function request<T>(
    path: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    signal?: AbortSignal,
    init?: RequestInit,
  ) {
    const endpoint = `${config.baseUrl.replace(/\/$/, "")}${path}`;
    let response: Response;
    try {
      response = await fetch(endpoint, {
        ...init,
        headers: {
          accept: "application/json",
          authorization: `Token ${config.apiToken}`,
          ...init?.headers,
        },
        signal,
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new Error(
        `dbt Cloud request could not reach ${new URL(endpoint).origin}`,
        { cause: error },
      );
    }
    if (!response.ok) {
      const detail = await response.text().then((body) => {
        try {
          const parsed = JSON.parse(body) as {
            error?: unknown;
            message?: unknown;
          };
          const value = parsed.error ?? parsed.message;
          return typeof value === "string" ? value.slice(0, 300) : undefined;
        } catch {
          return undefined;
        }
      });
      throw new DbtCloudRequestError(response.status, path, detail);
    }
    return schema.parse(await response.json());
  }

  /** Reads `limit` and `offset` pages until one is short or `most` is met. */
  async function listPages<T>(
    path: string,
    schema: z.ZodType<{ data: T[] }, z.ZodTypeDef, unknown>,
    signal?: AbortSignal,
    most?: number,
  ): Promise<T[]> {
    const items: T[] = [];
    for (let page = 0; page < maxPages; page += 1) {
      const separator = path.includes("?") ? "&" : "?";
      const limit = Math.min(pageSize, (most ?? Infinity) - items.length);
      const response = await request(
        `${path}${separator}limit=${limit}&offset=${items.length}`,
        schema,
        signal,
      );
      items.push(...response.data);
      if (response.data.length < limit || items.length === most) return items;
    }
    throw new Error(`dbt Cloud pagination exceeded ${maxPages} pages`);
  }

  const runsPath = `/api/v2/accounts/${encodeURIComponent(config.accountId)}/runs/`;
  /** A run's cause is part of its trigger, which has to be asked for. */
  const related = (...names: string[]) =>
    `include_related=${encodeURIComponent(JSON.stringify(names))}`;
  const runResponseSchema = z.object({ data: runSchema });
  const summary = ({ steps: _, ...run }: z.output<typeof runSchema>) => run;

  return {
    async getAccount(signal) {
      return (
        await request(
          `/api/v3/accounts/${encodeURIComponent(config.accountId)}/`,
          accountResponseSchema,
          signal,
        )
      ).data;
    },
    async listProjects(signal) {
      return listPages(
        `/api/v3/accounts/${encodeURIComponent(config.accountId)}/projects/`,
        projectCollectionSchema,
        signal,
      );
    },
    async listJobs(signal) {
      return listPages(
        `/api/v3/accounts/${encodeURIComponent(config.accountId)}/jobs/`,
        jobCollectionSchema,
        signal,
      );
    },
    async triggerJob(jobId, input, signal) {
      const response = await request(
        `/api/v2/accounts/${encodeURIComponent(config.accountId)}/jobs/${encodeURIComponent(jobId)}/run/`,
        runResponseSchema,
        signal,
        {
          body: JSON.stringify({
            cause: input.cause,
            ...(input.stepsOverride
              ? { steps_override: input.stepsOverride }
              : {}),
          }),
          headers: { "content-type": "application/json" },
          method: "POST",
        },
      );
      return summary(response.data);
    },
    async retryJob(jobId, signal) {
      const response = await request(
        `/api/v2/accounts/${encodeURIComponent(config.accountId)}/jobs/${encodeURIComponent(jobId)}/rerun/`,
        runResponseSchema,
        signal,
        { method: "POST" },
      );
      return summary(response.data);
    },
    async listRuns(signal, limit) {
      // The API lists the oldest first unless asked otherwise.
      const runs = await listPages(
        `${runsPath}?order_by=-id&${related("trigger")}`,
        z.object({ data: z.array(runSchema) }),
        signal,
        Math.min(Math.max(Math.floor(limit ?? maxRuns), 1), maxRuns),
      );
      return runs.map(summary);
    },
    async getRun(runId, signal) {
      const response = await request(
        `${runsPath}${encodeURIComponent(runId)}/?${related("trigger")}`,
        runResponseSchema,
        signal,
      );
      return summary(response.data);
    },
    async getRunLogs(runId, signal) {
      // A run's logs come with its steps.
      const response = await request(
        `${runsPath}${encodeURIComponent(runId)}/?${related("run_steps")}`,
        runResponseSchema,
        signal,
      );
      return [...response.data.steps]
        .sort((a, b) => a.index - b.index)
        .map((step) => `== ${step.name}\n${step.logs ?? ""}`.trimEnd())
        .join("\n\n");
    },
    async listArtifacts(runId, signal) {
      return (
        await request(
          `${runsPath}${encodeURIComponent(runId)}/artifacts/`,
          artifactCollectionSchema,
          signal,
        )
      ).data;
    },
    async getArtifact(runId, path, signal) {
      try {
        return await request(
          `${runsPath}${encodeURIComponent(runId)}/artifacts/${path
            .split("/")
            .map(encodeURIComponent)
            .join("/")}`,
          z.record(z.unknown()),
          signal,
        );
      } catch (error) {
        // A run that stopped early, or never wrote the file, has none.
        if (error instanceof DbtCloudRequestError && error.status === 404)
          return undefined;
        throw error;
      }
    },
    async cancelRun(runId, signal) {
      const response = await request(
        `${runsPath}${encodeURIComponent(runId)}/cancel/`,
        runResponseSchema,
        signal,
        { method: "POST" },
      );
      return summary(response.data);
    },
  };
}
