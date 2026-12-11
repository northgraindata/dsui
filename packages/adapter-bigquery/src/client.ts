/* The parts of the BigQuery REST API v2 that the pages read. */
import { GoogleAuth } from "google-auth-library";
import type { BigQueryConfig } from "./context.js";

const BASE = "https://bigquery.googleapis.com/bigquery/v2";
const TRANSFERS = "https://bigquerydatatransfer.googleapis.com/v1";
const SCOPE = "https://www.googleapis.com/auth/bigquery";

export class BigQueryError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string,
  ) {
    super(message);
    this.name = "BigQueryError";
  }
}

export interface TableField {
  name: string;
  type: string;
  mode?: string;
  description?: string;
  fields?: TableField[];
}

export interface TableRef {
  projectId: string;
  datasetId: string;
  tableId: string;
}

export interface Table {
  tableReference: TableRef;
  type: string;
  schema?: { fields?: TableField[] };
  numRows?: string;
  numBytes?: string;
  creationTime?: string;
  lastModifiedTime?: string;
  expirationTime?: string;
  description?: string;
  requirePartitionFilter?: boolean;
  timePartitioning?: { type: string; field?: string };
  rangePartitioning?: { field: string };
  clustering?: { fields: string[] };
  view?: { query: string };
  materializedView?: { query: string; lastRefreshTime?: string };
}

export interface Job {
  jobReference: { projectId: string; jobId: string; location?: string };
  user_email?: string;
  state?: string;
  status?: {
    state: string;
    errorResult?: { reason: string; message: string };
  };
  configuration?: {
    jobType?: string;
    labels?: Record<string, string>;
    query?: { query: string };
    load?: { sourceUris?: string[]; destinationTable?: TableRef };
  };
  statistics?: {
    creationTime?: string;
    startTime?: string;
    endTime?: string;
    totalBytesProcessed?: string;
    totalSlotMs?: string;
    query?: {
      statementType?: string;
      totalBytesProcessed?: string;
      totalBytesBilled?: string;
      cacheHit?: boolean;
      numDmlAffectedRows?: string;
      queryPlan?: {
        name: string;
        status?: string;
        recordsRead?: string;
        recordsWritten?: string;
        slotMs?: string;
        shuffleOutputBytesSpilled?: string;
      }[];
      performanceInsights?: {
        stagePerformanceStandaloneInsights?: {
          stageId?: string;
          slotContention?: boolean;
          insufficientShuffleQuota?: boolean;
        }[];
        stagePerformanceChangeInsights?: { stageId?: string }[];
      };
    };
  };
}

export interface QueryResponse {
  jobComplete: boolean;
  jobReference?: { jobId: string; location?: string };
  schema?: { fields?: TableField[] };
  rows?: Row[];
  totalRows?: string;
  totalBytesProcessed?: string;
  numDmlAffectedRows?: string;
}

export interface Row {
  f: { v: unknown }[];
}

export interface Routine {
  routineReference: { datasetId: string; routineId: string };
  routineType?: string;
  language?: string;
  definitionBody?: string;
  lastModifiedTime?: string;
}

export interface Model {
  modelReference: { datasetId: string; modelId: string };
  modelType?: string;
  lastModifiedTime?: string;
}

export interface Transfer {
  /** `projects/p/locations/l/transferConfigs/id`. */
  name: string;
  displayName: string;
  dataSourceId: string;
  destinationDatasetId?: string;
  schedule?: string;
  disabled?: boolean;
  nextRunTime?: string;
  params?: Record<string, unknown>;
}

export interface TransferRun {
  state: string;
  runTime?: string;
  startTime?: string;
  endTime?: string;
  errorStatus?: { message?: string };
}

export type TokenSource = () => Promise<string>;

function tokenSource(config: BigQueryConfig): TokenSource {
  const auth = new GoogleAuth({
    scopes: [SCOPE],
    ...(config.method === "service-account" ? { keyFile: config.keyFile } : {}),
  });
  return async () => {
    const token = await auth.getAccessToken();
    if (!token) throw new Error("Google returned no access token.");
    return token;
  };
}

type Query = Record<string, string | number | boolean | undefined>;

export function createBigQueryClient(
  config: BigQueryConfig,
  token: TokenSource = tokenSource(config),
  send: typeof fetch = fetch,
) {
  const project = encodeURIComponent(config.projectId);

  async function request<T>(
    path: string,
    options: {
      query?: Query;
      body?: unknown;
      method?: string;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const url = new URL(
      path.startsWith("https://") ? path : `${BASE}/projects/${project}${path}`,
    );
    for (const [key, value] of Object.entries(options.query ?? {}))
      if (value !== undefined) url.searchParams.set(key, String(value));
    const response = await send(url, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: {
        authorization: `Bearer ${await token()}`,
        ...(options.body ? { "content-type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
    if (!response.ok) {
      const failure = (await response.json().catch(() => ({}))) as {
        error?: { message?: string; errors?: { reason?: string }[] };
      };
      throw new BigQueryError(
        failure.error?.message ?? `BigQuery answered ${response.status}.`,
        response.status,
        failure.error?.errors?.[0]?.reason ?? "unknown",
      );
    }
    return (await response.json()) as T;
  }

  const dataset = (id: string) => `/datasets/${encodeURIComponent(id)}`;
  const table = (datasetId: string, tableId: string) =>
    `${dataset(datasetId)}/tables/${encodeURIComponent(tableId)}`;

  /** Follows page tokens up to `limit` entries. */
  async function all<T>(path: string, field: string, limit: number) {
    const found: T[] = [];
    let pageToken: string | undefined;
    do {
      const page = await request<Record<string, unknown>>(path, {
        query: { maxResults: Math.min(1_000, limit - found.length), pageToken },
      });
      found.push(...((page[field] as T[] | undefined) ?? []));
      pageToken = (page.nextPageToken ?? page.pageToken) as string | undefined;
    } while (pageToken && found.length < limit);
    return found;
  }

  return {
    datasets: async () =>
      (
        await all<{ datasetReference: { datasetId: string } }>(
          "/datasets",
          "datasets",
          1_000,
        )
      ).map((entry) => entry.datasetReference.datasetId),

    tables: (datasetId: string) =>
      all<Pick<Table, "tableReference" | "type">>(
        `${dataset(datasetId)}/tables`,
        "tables",
        5_000,
      ),

    table: (datasetId: string, tableId: string) =>
      request<Table>(table(datasetId, tableId)),

    /** Stored rows, read without a query and so without a charge. */
    rows: async (datasetId: string, tableId: string, limit: number) =>
      (
        await request<{ rows?: Row[] }>(`${table(datasetId, tableId)}/data`, {
          query: { maxResults: limit },
        })
      ).rows ?? [],

    /**
     * The latest jobs. Without `bigquery.jobs.listAll` BigQuery refuses to
     * list other people's, so `ownOnly` says that the list is the caller's.
     */
    async jobs(limit: number) {
      const list = (allUsers: boolean) =>
        request<{ jobs?: Job[] }>("/jobs", {
          query: { allUsers, projection: "full", maxResults: limit },
        });
      try {
        return { jobs: (await list(true)).jobs ?? [], ownOnly: false };
      } catch (error) {
        if (!(error instanceof BigQueryError && error.status === 403))
          throw error;
        return { jobs: (await list(false)).jobs ?? [], ownOnly: true };
      }
    },

    job: (jobId: string) =>
      request<Job>(`/jobs/${encodeURIComponent(jobId)}`, {
        query: { location: config.location },
      }),

    cancel: (jobId: string) =>
      request<unknown>(`/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: "POST",
        query: { location: config.location },
      }),

    /** What BigQuery would do with a statement, free and without running it. */
    dryRun: (sql: string, signal?: AbortSignal) =>
      request<Job>("/jobs", {
        signal,
        body: {
          jobReference: {
            projectId: config.projectId,
            location: config.location,
          },
          configuration: {
            dryRun: true,
            query: { query: sql, useLegacySql: false },
          },
        },
      }),

    query: (
      sql: string,
      maxResults: number,
      signal?: AbortSignal,
      params?: Record<string, string>,
    ) =>
      request<QueryResponse>("/queries", {
        signal,
        body: {
          query: sql,
          useLegacySql: false,
          location: config.location,
          maxResults,
          maximumBytesBilled: String(config.maximumBytesBilled),
          timeoutMs: 10_000,
          ...(params
            ? {
                parameterMode: "NAMED",
                queryParameters: Object.entries(params).map(
                  ([name, value]) => ({
                    name,
                    parameterType: { type: "STRING" },
                    parameterValue: { value },
                  }),
                ),
              }
            : {}),
        },
      }),

    routines: (datasetId: string) =>
      all<Routine>(`${dataset(datasetId)}/routines`, "routines", 1_000),

    models: (datasetId: string) =>
      all<Model>(`${dataset(datasetId)}/models`, "models", 1_000),

    load: (uri: string, target: TableRef, format: string, write: string) =>
      request<Job>("/jobs", {
        body: {
          jobReference: {
            projectId: config.projectId,
            location: config.location,
          },
          configuration: {
            load: {
              sourceUris: [uri],
              destinationTable: target,
              sourceFormat: format,
              autodetect: true,
              writeDisposition: write,
            },
          },
        },
      }),

    transfers: async () =>
      (
        await request<{ transferConfigs?: Transfer[] }>(
          `${TRANSFERS}/projects/${project}/locations/${config.location.toLowerCase()}/transferConfigs`,
          { query: { pageSize: 100 } },
        )
      ).transferConfigs ?? [],

    transferRuns: async (name: string) =>
      (
        await request<{ transferRuns?: TransferRun[] }>(
          `${TRANSFERS}/${name}/runs`,
          { query: { pageSize: 20 } },
        )
      ).transferRuns ?? [],

    runTransfer: (name: string) =>
      request<unknown>(`${TRANSFERS}/${name}:startManualRuns`, {
        body: { requestedRunTime: new Date().toISOString() },
      }),

    pauseTransfer: (name: string, disabled: boolean) =>
      request<unknown>(`${TRANSFERS}/${name}`, {
        method: "PATCH",
        query: { updateMask: "disabled" },
        body: { disabled },
      }),

    results: (jobId: string, maxResults: number, signal?: AbortSignal) =>
      request<QueryResponse>(`/queries/${encodeURIComponent(jobId)}`, {
        signal,
        query: { location: config.location, maxResults, timeoutMs: 10_000 },
      }),
  };
}

export type BigQueryClient = ReturnType<typeof createBigQueryClient>;
