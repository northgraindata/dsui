import { randomUUID } from "node:crypto";
import { z } from "@northgraindata/dsui-adapter-sdk";

import { KeewanoError } from "./errors.js";
import { createKeewanoMcp } from "./mcp.js";

const API = "https://api.keewano.com/v1";
const TIMEOUT_MS = 30_000;
/** Keewano stops a query after about two minutes. */
const JOB_LIMIT_MS = 150_000;
const PAGE_SIZE = 500;

const problem = z.object({ code: z.string(), detail: z.string() });

const project = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  timezone: z.string().nullish(),
  project_type: z.string().optional(),
  is_demo: z.boolean().optional(),
  data_window: z.object({ start: z.string(), end: z.string() }).nullish(),
});

const eventType = z.object({
  kdb_type_id: z.number(),
  name: z.string(),
  data_type: z.string(),
  description: z.string().optional(),
  category: z.string().optional(),
});

const savedReport = z.object({
  id: z.string(),
  name: z.string(),
  variant: z.string(),
  description: z.string().optional(),
});

const job = z.object({
  query_id: z.string(),
  status: z.string(),
  stats: z
    .object({ users_scanned: z.number(), events_processed: z.number() })
    .optional(),
  error: problem.optional(),
  report: z.unknown().optional(),
});

export type Project = z.output<typeof project>;
export type EventType = z.output<typeof eventType>;
export type SavedReport = z.output<typeof savedReport>;
export type JobResult = {
  report: unknown;
  stats?: z.output<typeof job>["stats"];
};

export interface ClientOptions {
  token: string;
  projectId: string;
  request?: (url: string, init: RequestInit) => Promise<Response>;
}

export type KeewanoClient = ReturnType<typeof createKeewanoClient>;

function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new KeewanoError("Keewano answered in an unexpected format");
  return parsed.data;
}

async function body(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new KeewanoError("Keewano answered in an unexpected format");
  }
}

async function wait(ms: number, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  await new Promise((resolve) => setTimeout(resolve, ms));
  signal?.throwIfAborted();
}

export function createKeewanoClient({
  token,
  projectId,
  request = fetch,
}: ClientOptions) {
  const root = `${API}/projects/${encodeURIComponent(projectId)}`;

  async function call(
    url: string,
    init: { body?: unknown; signal?: AbortSignal } = {},
  ): Promise<Response> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response;
    try {
      response = await request(url, {
        method: init.body === undefined ? "GET" : "POST",
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
          ...(init.body === undefined
            ? {}
            : {
                "content-type": "application/json",
                "idempotency-key": randomUUID(),
              }),
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        // A large result is a signed link, which must never get the token.
        redirect: "manual",
        signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      });
    } catch {
      init.signal?.throwIfAborted();
      throw new KeewanoError("Keewano could not be reached");
    }
    if (response.status === 303)
      throw new KeewanoError(
        "The result is over 1 MiB. Narrow the query or add a LIMIT.",
        "result_too_large",
      );
    if (response.ok) return response;
    const failure = problem.safeParse(await response.json().catch(() => null));
    if (failure.success)
      throw new KeewanoError(failure.data.detail, failure.data.code);
    throw new KeewanoError(`Keewano answered HTTP ${response.status}`);
  }

  async function get<S extends z.ZodType>(url: string, schema: S) {
    return parse(schema, await body(await call(url)));
  }

  async function all<S extends z.ZodType>(path: string, item: S) {
    const found: z.output<S>[] = [];
    let next: string | undefined;
    do {
      const url = new URL(`${root}/${path}`);
      url.searchParams.set("page_size", String(PAGE_SIZE));
      if (next) url.searchParams.set("page_token", next);
      const page = await get(
        url.href,
        z.object({
          items: z.array(z.unknown()),
          next_page_token: z.string().nullish(),
        }),
      );
      found.push(...page.items.map((entry) => parse(item, entry)));
      next = page.next_page_token ?? undefined;
    } while (next);
    return found;
  }

  /** Creates a query job, waits for it and returns what it found. */
  async function run(
    path: string,
    input: unknown,
    signal?: AbortSignal,
  ): Promise<JobResult> {
    const deadline = Date.now() + JOB_LIMIT_MS;
    let response = await call(`${root}/${path}`, { body: input, signal });
    let current = parse(job, await body(response));
    const url = `${root}/queries/${encodeURIComponent(current.query_id)}`;
    while (current.status === "running") {
      if (Date.now() > deadline)
        throw new KeewanoError("The query is still running after 150 seconds");
      const seconds = Number(response.headers.get("retry-after")) || 2;
      await wait(seconds * 1000, signal);
      response = await call(url, { signal });
      current = parse(job, await body(response));
    }
    if (current.status !== "succeeded")
      throw new KeewanoError(
        current.error?.detail ?? `The query ${current.status}`,
        current.error?.code,
      );
    if (current.report !== undefined && current.report !== null)
      return { report: current.report, stats: current.stats };
    const result = await call(`${url}/result?format=json`, { signal });
    return {
      report: result.status === 204 ? null : await body(result),
      stats: current.stats,
    };
  }

  return {
    ...createKeewanoMcp({ token, projectId, request }),
    me: () => get(`${API}/me`, z.object({ org_id: z.unknown() })),
    project: () => get(root, project),
    eventTypes: () => all("event-types", eventType),
    savedReports: () => all("saved-reports", savedReport),
    savedReport: (id: string) =>
      get(`${root}/saved-reports/${encodeURIComponent(id)}`, savedReport),
    sql: (query: string, signal?: AbortSignal) =>
      run("queries/sql", { query }, signal),
    lua: (script: string, signal?: AbortSignal) =>
      run("queries/lua", { script, filters: [] }, signal),
    kpi: (input: Record<string, unknown>) => run("queries/kpi", input),
    retention: (input: Record<string, unknown>) =>
      run("queries/retention", input),
    runReport: (id: string, window: { from?: number; to?: number }) =>
      run(`saved-reports/${encodeURIComponent(id)}/run`, window),
  };
}
