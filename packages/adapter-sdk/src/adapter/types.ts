import type { z } from "zod";
import type { AnyActionDefinition } from "../action/index";
import type { BlobStore } from "../blob";
import type { CostsCapability } from "../cost/index";
import type { DatasetsCapability } from "../dataset/index";
import type { AnyJobDefinition } from "../job";
import type { AnyPageDefinition } from "../page/index";
import type { AnyResourceDefinition } from "../resource/index";
import type { AnyRouteDefinition } from "../route";
import type { AnySignalDefinition } from "../signal";
import type { AnyStoreDefinition } from "../store/index";
import type { AdapterNavigation, AdapterPresentation } from "./presentation";

/**
 * Host API contract version, independent of the npm package version.
 * Adapter definitions record it so the host can detect incompatibility.
 *
 * @example
 * ```ts
 * adapter.sdkVersion === ADAPTER_SDK_VERSION; // true
 * ```
 */
export const ADAPTER_API_VERSION = "0.3.0";
/**
 * Contract versions a host can still load. A newer version only adds optional
 * members, so a definition built against an older one keeps working.
 */
export const SUPPORTED_ADAPTER_API_VERSIONS: readonly string[] = [
  "0.2.0",
  ADAPTER_API_VERSION,
];
/** @deprecated Use ADAPTER_API_VERSION. This is a host contract, not npm SemVer. */
export const ADAPTER_SDK_VERSION = ADAPTER_API_VERSION;

/**
 * Adapter identity and presentation.
 *
 * Distinct from core's `AdapterMetadata` (server-side presentation
 * overrides): this is the author-declared identity compiled into the
 * adapter definition.
 */
export interface AdapterInfo {
  /** Kebab-case id, e.g. `"warehouse"`. Doubles as the icon convention. */
  id: string;
  /** Display name shown in the adapter catalog. */
  name: string;
  /** SemVer version of the adapter itself, e.g. `"1.0.0"`. */
  version: string;
  /** Author or publisher name. */
  author?: string;
  /**
   * Icon URL shown in listings (marketplace, library, service picker).
   * Any absolute https URL or data URI; renderers fall back gracefully
   * when missing or unreachable.
   */
  iconUrl?: string;
  /** Optional catalog content shared by the host and connection flow. */
  presentation?: AdapterPresentation;
  /** The sidebar of a connected service; the host lists pages without it. */
  navigation?: AdapterNavigation;
  /** One-line description for listings. */
  description?: string;
}

/** Scheduling policy for host calls made with one connection method. */
export type ConnectionRequestConcurrency = "parallel" | "serial";

/**
 * One named connection method. When an adapter declares several ways to
 * connect (e.g. in-memory vs file vs remote), each method gets a
 * label and its own Zod schema for the fields the connection form shows
 * on that tab. The runtime validates against the selected method and tags
 * the parsed config with the `method` discriminator.
 */
export interface ConnectionMethodDefinition {
  /** Kebab-case id, e.g. `"file"`. Doubles as the `method` value in config. */
  readonly id: string;
  /** Tab label shown in the connection form, e.g. `"Local file"`. */
  readonly label: string;
  /** One-line description shown under the tab. */
  readonly description?: string;
  /** Defaults to `parallel`; `serial` queues requests for this method. */
  readonly requestConcurrency: ConnectionRequestConcurrency;
  /** Retain the adapter context after a request; 0 (default) disposes immediately. */
  readonly contextIdleTimeoutMs?: number;
  /** Zod object schema for this method's fields (excludes `method`). */
  readonly schema: z.ZodTypeAny;
  /**
   * Presentational grouping for related methods. Validation still
   * discriminates on the leaf `id`; the group never appears in the parsed
   * config.
   */
  readonly group?: {
    readonly id: string;
    readonly label: string;
    readonly description?: string;
  };
}

/**
 * An adapter definition: the composition root binding identity, context,
 * stores, resources, actions, and pages for one supported system.
 *
 * One definition supports many isolated instances (e.g. production and
 * development); adapter code must never rely on global singletons.
 * Created by {@link defineAdapter}; never constructed by hand.
 */
/**
 * One measurable health signal.
 *
 * `id` is an open string, not an enum: the host never interprets a signal, it
 * only carries it. An adapter reporting `disk` and a future one reporting
 * `cost_burn` use the same type, so adding a signal never requires a change
 * to the SDK or the server.
 */
export interface AdapterHealthCheck {
  /** Kebab-case signal id, unique within one adapter. */
  readonly id: string;
  /** Short human-readable label shown in health UI. */
  readonly label: string;
  /** Whether the signal is currently within expectations. */
  readonly ok: boolean;
  /** Optional measured value or explanation. */
  readonly detail?: string;
  /**
   * Where to look when this signal fails, as a path inside the service's
   * workspace such as `/dags`. A consumer may offer it as a link; it never
   * runs anything. Must start with a single `/`.
   */
  readonly href?: string;
}

/**
 * An adapter's health report.
 *
 * The score is computed by the adapter from its own signals rather than being
 * a static constant, because only the adapter knows what a healthy value is
 * for the system it talks to. A host-wide threshold would misread both a
 * local file and a remote HTTP API.
 */
export interface AdapterHealthReport {
  readonly status: "healthy" | "warning" | "unavailable" | "unknown";
  /** Overall health, 0-100. */
  readonly score: number;
  /** Round-trip time of the probe itself, when measured. */
  readonly latencyMs?: number;
  /** Individual signals behind the score. May be empty when none apply. */
  readonly checks: readonly AdapterHealthCheck[];
}

/** What the host lends a health probe besides the adapter's own context. */
export interface AdapterHealthRuntime {
  /** Binary storage private to the probed service. */
  readonly blobs: BlobStore;
}

export interface AdapterDefinition<TContext = unknown, TConfig = unknown> {
  /** Discriminant: always `"adapter"`. */
  readonly kind: "adapter";
  /** SDK version this definition was built with. */
  readonly sdkVersion: string;
  /** Host contract version; independent from the SDK's npm version. */
  readonly apiVersion?: string;
  /** Author-declared identity and presentation. */
  readonly metadata: AdapterInfo;
  /** Optional Zod schema validating per-instance configuration. */
  readonly connectionSchema?: z.ZodTypeAny;
  /**
   * Named connection methods. Present when the adapter declares
   * `connectionMethods`; `connectionSchema` is the synthesized
   * discriminated union over `method`.
   */
  readonly connectionMethods?: readonly ConnectionMethodDefinition[];
  /**
   * Builds runtime dependencies (API client, logger) for one configured
   * instance. Must not hold UI state. That belongs in stores.
   *
   * @param config - Validated instance configuration.
   */
  readonly createContext: (config: TConfig) => Promise<TContext> | TContext;
  /**
   * Releases context resources (pools, clients). Called once per
   * instance disposal.
   */
  readonly disposeContext?: (ctx: TContext) => Promise<void> | void;
  /**
   * Reports this service's health from its own signals.
   *
   * Required so that every adapter states what "healthy" means for the
   * system it integrates with. The host still probes the connection itself,
   * so an adapter that throws or omits this function degrades to a
   * reachability-only report rather than failing the service.
   *
   * Receives the built context, so an adapter with several connection
   * methods can vary its checks per method (a local project differs from a
   * hosted account).
   */
  readonly health: (
    ctx: TContext,
    runtime: AdapterHealthRuntime,
  ) => Promise<AdapterHealthReport>;
  /** Round-trip time above which this service is degraded, when declared. */
  readonly latencyBudgetMs?: number;
  /** Adapter- and page-scoped store definitions. */
  readonly stores: readonly AnyStoreDefinition[];
  /** External-data definitions. */
  readonly resources: readonly AnyResourceDefinition[];
  /** Command/mutation definitions. */
  readonly actions: readonly AnyActionDefinition[];
  /** Route definitions. */
  readonly pages: readonly AnyPageDefinition[];
  /** Scheduled background work, instantiated once per configured service. */
  readonly jobs: readonly AnyJobDefinition<TContext>[];
  /** Signals this adapter is allowed to emit into DSUI's event stream. */
  readonly signals: readonly AnySignalDefinition[];
  /** HTTP endpoints each configured service serves. */
  readonly routes: readonly AnyRouteDefinition<TContext>[];
  /**
   * Describes the data this system holds, when it can do so cheaply.
   *
   * Optional: a plugin that needs it skips services whose adapter does not
   * declare it, so an adapter adopts it when it is ready.
   */
  readonly datasets?: DatasetsCapability<TContext>;
  /** Says what this system costs, when it can read its own billing. */
  readonly costs?: CostsCapability<TContext>;
}

/**
 * Options accepted by {@link defineAdapter}.
 */
export interface DefineAdapterOptions<TContext, TConfig> {
  /** Adapter identity and presentation. */
  metadata: AdapterInfo;
  /**
   * Named connection methods keyed by kebab-case id. Each entry is either
   * a leaf with a label and a Zod object schema for its fields, or a group
   * with a label and nested `methods` rendered as sub-tabs. Groups are
   * presentational only: the definition exposes the flattened leaves and
   * `connectionSchema` is synthesized from them as a discriminated union
   * over `method`. With one leaf total the form shows its fields without
   * tabs.
   */
  connectionMethods?: Record<
    string,
    | {
        label: string;
        description?: string;
        /** Defaults to `parallel`; `serial` queues requests for this method. */
        requestConcurrency?: ConnectionRequestConcurrency;
        contextIdleTimeoutMs?: number;
        schema: z.ZodTypeAny;
      }
    | {
        label: string;
        description?: string;
        methods: Record<
          string,
          {
            label: string;
            description?: string;
            /** Defaults to `parallel`; `serial` queues requests for this method. */
            requestConcurrency?: ConnectionRequestConcurrency;
            contextIdleTimeoutMs?: number;
            schema: z.ZodTypeAny;
          }
        >;
      }
  >;
  /**
   * Builds the context for one instance. May be omitted for adapters
   * with no runtime dependencies (context defaults to `{}`).
   */
  context?: (config: TConfig) => Promise<TContext> | TContext;
  /** Releases context resources on instance disposal. */
  disposeContext?: (ctx: TContext) => Promise<void> | void;
  /**
   * Reports this service's health from its own signals. Required.
   *
   * @see {@link AdapterDefinition.health}
   */
  health: (
    ctx: TContext,
    runtime: AdapterHealthRuntime,
  ) => Promise<AdapterHealthReport>;
  /**
   * Round-trip time above which this service is considered degraded.
   *
   * A local file may answer in single-digit milliseconds, so a host-wide
   * threshold could report it as degraded. Adapters declare what "slow"
   * means for the system they integrate with; the host uses this to explain
   * a warning the adapter raised.
   */
  latencyBudgetMs?: number;
  /** Store definitions used by this adapter. */
  stores?: readonly AnyStoreDefinition[];
  /** Resource definitions used by this adapter. */
  resources?: readonly AnyResourceDefinition[];
  /** Action definitions used by this adapter. */
  actions?: readonly AnyActionDefinition[];
  /** Page definitions used by this adapter. */
  pages?: readonly AnyPageDefinition[];
  /** Scheduled background jobs run once for every configured service. */
  jobs?: readonly AnyJobDefinition<TContext>[];
  /** Signal definitions referenced by the adapter's jobs. */
  signals?: readonly AnySignalDefinition[];
  /** HTTP endpoints, served per configured service. */
  routes?: readonly AnyRouteDefinition<TContext>[];
  /**
   * Lists and measures the datasets (tables, files, assets) behind a service.
   *
   * @see {@link DatasetsCapability}
   */
  datasets?: DatasetsCapability<TContext>;
  /** Reports usage, billed amounts and ways to spend less. */
  costs?: CostsCapability<TContext>;
}
