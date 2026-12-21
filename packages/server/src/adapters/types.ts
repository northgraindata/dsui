import type {
  AdapterDefinition,
  AdapterInfo,
  DatasetObservation,
  DatasetPage,
  DatasetRef,
  PageDocument,
  SignalType,
} from "@northgraindata/dsui-adapter-sdk";
import type { HealthStatus } from "@northgraindata/dsui-core";

/**
 * Where an adapter comes from. Every bundled or community adapter resolves
 * through the same loader; nothing in the server names an adapter package
 * directly.
 */
export type AdapterPackageSource =
  | {
      /** Bare package name (`@acme/dsui-adapter-x`) or absolute bundle path. */
      package: string;
      /** Exact SemVer version. Absent = resolve locally, run in-process. */
      version?: string;
      /** SHA-512 tarball SRI. Required with `version`. */
      integrity?: string;
      /** Bundle entry override, e.g. `./dist/adapter.mjs`. */
      entry?: string;
      source?: undefined;
    }
  | {
      /** Pinned GitHub source: manifest and bundle fetched from a commit. */
      source: "git";
      /** `git+https://github.com/owner/repo` URL. */
      repository: string;
      /** Full commit SHA; floating refs are not accepted. */
      commit: string;
      /** SRI digest (sha256/sha384/sha512) of the raw bundle. */
      integrity: string;
      /** Bundle entry override, e.g. `./dist/adapter.mjs`. */
      entry?: string;
    };

/** JSON Schema (draft 2020-12-ish) for a Zod input or connection schema. */
export type JsonSchema = Record<string, unknown>;

export interface LoadedConnectionMethod {
  id: string;
  label: string;
  description?: string;
  requestConcurrency: "parallel" | "serial";
  contextIdleTimeoutMs: number;
  schema: JsonSchema;
  group?: {
    id: string;
    label: string;
    description?: string;
  };
}

export interface ResourceCatalogEntry {
  id: string;
  description?: string;
  policy?: "metadata" | "preview" | "sql";
  inputSchema?: JsonSchema;
  refresh?: { kind: string; intervalMs?: number };
}
export interface ActionCatalogEntry {
  id: string;
  description?: string;
  safe?: boolean;
  inputSchema?: JsonSchema;
}
export interface PageCatalogEntry {
  path: string;
}
export interface ComponentCatalogEntry {
  id: string;
  path: string;
}
export interface JobCatalogEntry {
  id: string;
  inputSchema?: JsonSchema;
  schedule?: string;
  intervalMs?: number;
  concurrency: "singleton" | "per-key";
  timeoutMs: number;
  retry: { maxAttempts: number; backoffMs: number };
}
export interface RouteCatalogEntry {
  id: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  /** `principal`, or the connection field holding the shared secret. */
  auth: "principal" | { token: string };
  permission: "inspect" | "execute";
  maxBodyBytes: number;
  timeoutMs: number;
}
export interface SignalCatalogEntry {
  id: string;
  type: SignalType;
  schema: JsonSchema;
}
export interface AdapterCatalog {
  resources: ResourceCatalogEntry[];
  actions: ActionCatalogEntry[];
  pages: PageCatalogEntry[];
  components: ComponentCatalogEntry[];
  jobs: JobCatalogEntry[];
  signals: SignalCatalogEntry[];
  routes: RouteCatalogEntry[];
  /**
   * Optional abilities the adapter declares beyond resources and actions, for
   * example `datasets`. Open strings: the host carries them to plugins and
   * never branches on a value it does not implement.
   */
  capabilities?: string[];
}

export interface AdapterHealth extends HealthStatus {}

export interface AdapterExecutionContext {
  /** Stable DSUI service id used to isolate persisted adapter state. */
  readonly persistenceNamespace: string;
}

export interface AdapterHealthContext {
  readonly persistenceNamespace?: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

/**
 * Execution backend behind a loaded adapter. Local adapters run the SDK
 * in-process; verified community adapters run in an `adapter-host`
 * subprocess. Both sides honor this contract, so services never branch
 * on adapter origin.
 */
export interface AdapterBackend {
  processes?(): { pid: number; serviceId: string | null }[];
  /** Release isolated hosts during runtime shutdown or adapter replacement. */
  close?(drain?: boolean): Promise<void>;
  /** Release the host for a removed or reconfigured service. */
  invalidateService?(namespace: string): Promise<void>;
  /** Validate a connection object; returns the parsed value. */
  validateConnection(connection: unknown): unknown;
  /** Probe: instantiate (and dispose) against a connection. */
  checkHealth(
    connection: unknown,
    context?: AdapterHealthContext,
  ): Promise<HealthStatus>;
  /** Renders and validates an adapter page for a concrete path. */
  renderPage(
    connection: unknown,
    path: string,
    context?: AdapterExecutionContext,
  ): Promise<PageDocument>;
  /** Execute one resource query; throws AdapterExecutionError on failure. */
  executeResource(
    resourceId: string,
    connection: unknown,
    input: unknown,
    context?: AdapterExecutionContext,
  ): Promise<{ data: unknown }>;
  /** Execute one action; cancellable in-process, timeout-bound remotely. */
  executeAction(
    actionId: string,
    connection: unknown,
    input: unknown,
    signal?: AbortSignal,
    context?: AdapterExecutionContext,
  ): Promise<{
    result:
      | { status: "success"; data: unknown }
      | { status: "error"; message: string };
    emissions: readonly {
      signalId: string;
      payload: unknown;
      idempotencyKey?: string;
    }[];
  }>;
  /** Execute one scheduled job for a configured service instance. */
  executeJob(
    jobId: string,
    connection: unknown,
    input: unknown,
    options: { runId: string; signal: AbortSignal; timeoutMs: number },
    context?: AdapterExecutionContext,
  ): Promise<
    readonly { signalId: string; payload: unknown; idempotencyKey?: string }[]
  >;
  /** Serve one HTTP request for a declared route. */
  executeRoute(
    routeId: string,
    connection: unknown,
    call: RouteCall,
    options: { signal: AbortSignal; timeoutMs: number },
    context?: AdapterExecutionContext,
  ): Promise<RouteReply>;
  /** Page through the datasets of an adapter that declares `datasets`. */
  listDatasets?(
    connection: unknown,
    input: { cursor?: string; limit: number },
    options: { signal?: AbortSignal; timeoutMs: number },
    context?: AdapterExecutionContext,
  ): Promise<DatasetPage>;
  /** Measure datasets of an adapter that declares `datasets`. */
  observeDatasets?(
    connection: unknown,
    refs: readonly DatasetRef[],
    options: { signal?: AbortSignal; timeoutMs: number },
    context?: AdapterExecutionContext,
  ): Promise<DatasetObservation[]>;
  /**
   * One read of an adapter that declares `costs`. The caller validates the
   * answer against the schema of the operation it asked for.
   */
  readCosts?(
    connection: unknown,
    operation: "usage" | "workloads" | "findings",
    input: unknown,
    options: { signal?: AbortSignal; timeoutMs: number },
    context?: AdapterExecutionContext,
  ): Promise<unknown>;
}

/** One HTTP request for an adapter route, with its body already on disk. */
export interface RouteCall {
  method: RouteCatalogEntry["method"];
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  headers: Record<string, string>;
  /** File holding the request body. The adapter host reads and deletes it. */
  bodyPath?: string;
}

export interface RouteReply {
  status: number;
  headers: Record<string, string>;
  body?: Uint8Array;
  emissions: readonly {
    signalId: string;
    payload: unknown;
    idempotencyKey?: string;
  }[];
}

/** Load outcome per adapter id, served alongside the adapter list. */
export interface AdapterReadiness {
  status: "ok" | "unavailable";
  detail?: string;
}

/**
 * A loaded adapter ready to serve: resolved metadata and catalog plus
 * an execution backend. The registry key (logical id) always equals
 * `metadata.id`.
 */
export interface LoadedAdapter {
  readonly id: string;
  readonly metadata: AdapterInfo;
  /** JSON Schema for the connection object; absent when unavailable. */
  readonly connectionSchema?: JsonSchema;
  /** Named connection methods; absent for adapters that declare none. */
  readonly connectionMethods?: LoadedConnectionMethod[];
  readonly catalog: AdapterCatalog;
  readonly backend: AdapterBackend;
  /** The live definition. Present for in-process adapters only. */
  readonly definition?: AdapterDefinition;
  /** Verified browser component bundle for external adapters. */
  readonly browserBundlePath?: string;
}

export class AdapterLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterLoadError";
  }
}

export class AdapterExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdapterExecutionError";
  }
}
