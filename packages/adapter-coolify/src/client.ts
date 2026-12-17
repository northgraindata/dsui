import { z } from "@northgraindata/dsui-adapter-sdk";

const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

export interface CoolifyConfig {
  baseUrl: string;
  apiToken: string;
}

const text = z.string().nullable().optional();
const named = { uuid: z.string(), name: z.string() };

const server = z.object({
  ...named,
  ip: text,
  description: text,
  is_reachable: z.boolean().nullable().optional(),
  is_usable: z.boolean().nullable().optional(),
});
const application = z.object({
  ...named,
  status: text,
  fqdn: text,
  git_repository: text,
  git_branch: text,
});
const service = z.object({ ...named, status: text, description: text });
const database = z.object({
  ...named,
  status: text,
  type: text,
  description: text,
});
const deployment = z.object({
  deployment_uuid: z.string(),
  application_name: text,
  server_name: text,
  status: text,
  commit_message: text,
  created_at: text,
});
const queued = z.object({
  message: text,
  deployments: z
    .array(z.object({ message: text, deployment_uuid: text }))
    .optional(),
});

export type CoolifyServer = z.output<typeof server>;
export type CoolifyApplication = z.output<typeof application>;
export type CoolifyService = z.output<typeof service>;
export type CoolifyDatabase = z.output<typeof database>;
export type CoolifyDeployment = z.output<typeof deployment>;

/** The API lives at /api/v1 whatever path the owner pasted. */
export function apiRoot(baseUrl: string): URL {
  const url = new URL(baseUrl);
  url.pathname = "/api/v1";
  url.search = "";
  url.hash = "";
  return url;
}

export class CoolifyError extends Error {}

export class CoolifyClient {
  readonly #root: URL;

  constructor(
    private readonly config: CoolifyConfig,
    private readonly request: (
      input: URL,
      init: RequestInit,
    ) => Promise<Response> = (input, init) => fetch(input, init),
  ) {
    this.#root = apiRoot(config.baseUrl);
  }

  async #call(
    method: "GET" | "POST",
    path: string,
    query: Record<string, string> = {},
  ): Promise<string> {
    const url = new URL(`${this.#root.href}/${path}`);
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, value);
    let response: Response;
    try {
      response = await this.request(url, {
        method,
        headers: {
          authorization: `Bearer ${this.config.apiToken}`,
          accept: "application/json",
        },
        // A redirect would carry the token to another address.
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new CoolifyError("Coolify could not be reached");
    }
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_BYTES)
      throw new CoolifyError("Coolify response exceeded the size limit");
    if (response.status === 401 || response.status === 403)
      throw new CoolifyError("Coolify refused the token");
    if (!response.ok)
      throw new CoolifyError(`Coolify answered HTTP ${response.status}`);
    return raw;
  }

  async #list<S extends z.ZodType>(path: string, schema: S) {
    const raw = await this.#call("GET", path);
    try {
      return z.array(schema).parse(JSON.parse(raw));
    } catch {
      throw new CoolifyError("Coolify answered in an unexpected format");
    }
  }

  async version(): Promise<string> {
    return (await this.#call("GET", "version")).trim().replace(/^"|"$/g, "");
  }
  servers() {
    return this.#list("servers", server);
  }
  applications() {
    return this.#list("applications", application);
  }
  services() {
    return this.#list("services", service);
  }
  databases() {
    return this.#list("databases", database);
  }
  deployments() {
    return this.#list("deployments", deployment);
  }

  /** Newer Coolify takes POST, older takes GET; the other answers 404 or 405. */
  async #act(path: string, query: Record<string, string> = {}) {
    let raw: string;
    try {
      raw = await this.#call("POST", path, query);
    } catch (error) {
      if (
        !(error instanceof CoolifyError) ||
        !/HTTP (404|405)/.test(error.message)
      )
        throw error;
      raw = await this.#call("GET", path, query);
    }
    try {
      return queued.parse(JSON.parse(raw));
    } catch {
      return { message: null };
    }
  }

  deploy(uuid: string, force: boolean) {
    return this.#act("deploy", { uuid, force: String(force) });
  }
  restart(uuid: string) {
    return this.#act(`applications/${encodeURIComponent(uuid)}/restart`);
  }
}
