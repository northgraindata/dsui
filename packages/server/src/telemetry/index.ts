import { randomUUID } from "node:crypto";
import { arch, platform } from "node:os";
import { z } from "zod";
import type { DsuiDatabase } from "../db/database";
import { readSettings, writeSettings } from "../db/settings";
import {
  OFFICIAL_ADAPTERS,
  OFFICIAL_PLUGINS,
  OFFICIAL_PRO_PLUGINS,
} from "./catalog.generated";

/**
 * Anonymous, aggregate usage telemetry for self-hosted installs.
 *
 * It is sent to the DSUI cloud API relay, never to PostHog directly, so an OSS
 * server carries no analytics key. The payload is the whole contract: every
 * field is listed in `telemetryEventSchema` and documented in
 * `apps/docs/content/docs/reference/telemetry.mdx`.
 */

/** Relay that validates, rate-limits and forwards events. Override with DSUI_TELEMETRY_URL. */
export const DEFAULT_TELEMETRY_URL =
  "https://cloud.dsui.northgraindata.com/telemetry/v1";

const SEND_TIMEOUT_MS = 3_000;
const HEARTBEAT_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Adapter ids reported by name. A service can use a community adapter whose id
 * the operator chose, which can identify them, so anything else is "other".
 */
/** First-party plugins reported by name; any other package counts as "other". */
const KNOWN_PLUGINS = [...OFFICIAL_PLUGINS, ...OFFICIAL_PRO_PLUGINS] as const;
const PLUGIN_PACKAGE_PREFIX = "@northgraindata/dsui-plugin-";

/** Audited user actions counted between reports. */
const USAGE_ACTIONS = {
  "action.execute": "actionsExecuted",
  "plugin.procedure.execute": "pluginProcedures",
  "plugin.action.execute": "pluginActionsExecuted",
  "service.create": "servicesCreated",
  "resource.read": "resourceReads",
  "plugin.resource.read": "resourceReads",
} as const;
const MAX_USAGE_KEYS = 8;
const MAX_USAGE_DIMENSION_KEYS = 16;
const MAX_ERROR_KEYS = 32;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const telemetryEventSchema = z
  .object({
    event: z.enum(["server_started", "server_heartbeat"]),
    schemaVersion: z.literal(2),
    installId: z.string().uuid(),
    version: z.string().max(40),
    os: z.string().max(20),
    arch: z.string().max(20),
    runtime: z.string().max(40),
    product: z.enum(["dsui", "dsui-pro", "dsui-cloud"]),
    deployment: z.enum(["docker", "managed", "other"]),
    internal: z.boolean(),
    uptimeSeconds: z.number().int().min(0),
    serviceCounts: z.record(z.number().int().min(0)),
    pluginCount: z.number().int().min(0),
    pluginKinds: z.record(z.number().int().min(0)),
    usageSinceLastReport: z
      .record(z.number().int().min(0))
      .refine((usage) => Object.keys(usage).length <= MAX_USAGE_KEYS),
    activeUsers24h: z.number().int().min(0),
    usageByAdapter: z
      .record(z.string().max(40), z.number().int().min(0))
      .refine((usage) => Object.keys(usage).length <= MAX_USAGE_DIMENSION_KEYS),
    usageByPlugin: z
      .record(z.string().max(40), z.number().int().min(0))
      .refine((usage) => Object.keys(usage).length <= MAX_USAGE_DIMENSION_KEYS),
    installAgeDays: z.number().int().min(0),
    ci: z.boolean(),
    errors: z
      .record(z.number().int().min(0))
      .refine((errors) => Object.keys(errors).length <= MAX_ERROR_KEYS),
  })
  .strict();

export type TelemetryEvent = z.infer<typeof telemetryEventSchema>;

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Whether telemetry may be sent.
 *
 * Any single opt-out wins: DSUI_TELEMETRY=off, DO_NOT_TRACK=1, or
 * `telemetry.enabled: false` in the config file.
 */
export function telemetryEnabled(
  env: Env,
  config?: { telemetry?: { enabled?: boolean } },
): boolean {
  const flag = env.DSUI_TELEMETRY?.trim().toLowerCase();
  if (flag === "off" || flag === "0" || flag === "false") return false;
  const dnt = env.DO_NOT_TRACK?.trim().toLowerCase();
  if (dnt === "1" || dnt === "true") return false;
  return config?.telemetry?.enabled !== false;
}

const installSchema = z.object({
  id: z.string().uuid(),
  createdAt: z.string().datetime().optional(),
});

/** Random per-install id and when it was made, created on first use and stored in the settings table. */
export function readInstall(
  database: DsuiDatabase,
): z.infer<typeof installSchema> {
  const read = () =>
    readSettings(database.sqlite, "telemetry", "install", installSchema, {
      id: "",
    });
  const stored = read();
  if (stored.revision > 0) return stored.value;
  writeSettings(
    database.sqlite,
    "telemetry",
    "install",
    { id: randomUUID(), createdAt: new Date().toISOString() },
    0,
  );
  // A concurrent writer may have won the compare-and-swap, so read back.
  return read().value;
}

export function readInstallId(database: DsuiDatabase): string {
  return readInstall(database).id;
}

export function installAgeDays(
  createdAt: string | undefined,
  now = Date.now(),
) {
  if (!createdAt) return 0;
  return Math.max(0, Math.floor((now - Date.parse(createdAt)) / MS_PER_DAY));
}

function increment(
  counts: Record<string, number>,
  key: string,
  amount: number,
): void {
  counts[key] = (counts[key] ?? 0) + amount;
}

function usageAdapter(
  row: { action: string; target: string; total: number },
  services: ReadonlyMap<string, string>,
  counts: Record<string, number>,
): void {
  if (row.action !== "resource.read" && row.action !== "action.execute") return;
  const adapter = services.get(row.target);
  if (!adapter) return;
  const key =
    adapter in counts ||
    Object.keys(counts).length < MAX_USAGE_DIMENSION_KEYS - 1
      ? adapter
      : "other";
  increment(counts, key, row.total);
}

function usagePlugin(
  row: { action: string; target: string; total: number },
  counts: Record<string, number>,
): number {
  if (
    row.action !== "plugin.action.execute" &&
    row.action !== "plugin.procedure.execute" &&
    row.action !== "plugin.resource.read"
  )
    return 0;
  const pluginId = row.target.split(".", 1)[0] ?? "";
  const plugin = (KNOWN_PLUGINS as readonly string[]).includes(pluginId)
    ? pluginId
    : "other";
  increment(counts, plugin, row.total);
  return row.action === "plugin.procedure.execute" &&
    row.target === "ai-agent.send"
    ? row.total
    : 0;
}

/** Aggregate product activity since the previous accepted report. */
export function countUsage(
  database: DsuiDatabase,
  since: string,
  services: ReadonlyMap<string, string>,
  now = Date.now(),
): {
  usageSinceLastReport: Record<string, number>;
  activeUsers24h: number;
  usageByAdapter: Record<string, number>;
  usageByPlugin: Record<string, number>;
} {
  const usage: Record<string, number> = {};
  for (const name of Object.values(USAGE_ACTIONS)) usage[name] = 0;
  usage.aiTasksCompleted = 0;
  const rows = database.sqlite
    .query<{ action: string; target: string; total: number }, [string]>(
      "SELECT action, target, COUNT(*) AS total FROM audit_events WHERE at >= ? GROUP BY action, target",
    )
    .all(since);
  const usageByAdapter: Record<string, number> = {};
  const usageByPlugin: Record<string, number> = {};
  for (const row of rows) {
    const name = USAGE_ACTIONS[row.action as keyof typeof USAGE_ACTIONS];
    if (name) increment(usage, name, row.total);
    usageAdapter(row, services, usageByAdapter);
    const aiTasks = usagePlugin(row, usageByPlugin);
    if (aiTasks) increment(usage, "aiTasksCompleted", aiTasks);
  }
  const activeUsers24h =
    database.sqlite
      .query<{ total: number }, [string]>(
        "SELECT COUNT(DISTINCT actor) AS total FROM audit_events WHERE at >= ?",
      )
      .get(new Date(now - MS_PER_DAY).toISOString())?.total ?? 0;
  return {
    usageSinceLastReport: usage,
    activeUsers24h,
    usageByAdapter,
    usageByPlugin,
  };
}

/** Counts plugin packages by first-party name; everything else is "other". */
export function countPluginKinds(packages: Iterable<string>) {
  const counts: Record<string, number> = {};
  for (const name of packages) {
    const short = name.startsWith(PLUGIN_PACKAGE_PREFIX)
      ? name.slice(PLUGIN_PACKAGE_PREFIX.length)
      : "";
    const key = (KNOWN_PLUGINS as readonly string[]).includes(short)
      ? short
      : "other";
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

/**
 * "managed" marks instances run by DSUI Cloud. The relay only believes it when
 * the request also carries the cloud-issued DSUI_TELEMETRY_TOKEN.
 */
export function deploymentKind(
  value: string | undefined,
): TelemetryEvent["deployment"] {
  return value === "docker" || value === "managed" ? value : "other";
}

/** Pro plugins identify the edition; the relay upgrades trusted managed installs to Cloud. */
export function productKind(
  deployment: TelemetryEvent["deployment"],
  pluginPackages: Iterable<string>,
): TelemetryEvent["product"] {
  if (deployment === "managed") return "dsui-cloud";
  return [...pluginPackages].some((name) =>
    [
      "@northgraindata/dsui-plugin-ai-diagnostics-pro",
      "@northgraindata/dsui-plugin-auth-pro",
      "@northgraindata/dsui-plugin-notifications-pro",
    ].includes(name),
  )
    ? "dsui-pro"
    : "dsui";
}

/** A built-in adapter's name, or "other": a community adapter's id can identify its operator. */
export function adapterBucket(adapter: string): string {
  return (OFFICIAL_ADAPTERS as readonly string[]).includes(adapter)
    ? adapter
    : "other";
}

export function countServicesByAdapter(
  adapters: Iterable<string>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const adapter of adapters) {
    const key =
      adapter in counts || Object.keys(counts).length < 31 ? adapter : "other";
    increment(counts, key, 1);
  }
  return counts;
}

/** CI runners and throwaway containers mint a new install id on every run. */
function isCi(env: Env): boolean {
  const value = (env.DSUI_CI ?? env.CI)?.trim().toLowerCase();
  return (
    value !== undefined && value !== "" && value !== "0" && value !== "false"
  );
}

export type TelemetryOptions = {
  installId: string;
  version: string;
  env?: Env;
  url?: string;
  /** Injectable for tests, like the adapter and plugin installers. */
  fetch?: typeof fetch;
  /** Current usage snapshot, read each time an event is built. */
  snapshot: () => {
    serviceAdapters: Iterable<string>;
    pluginPackages: Iterable<string>;
    usage: ReturnType<typeof countUsage>;
    /** Faults since the previous report, by category and built-in adapter. */
    errors: Record<string, number>;
    installCreatedAt: string | undefined;
  };
  /** Called after the relay accepts the event, to clear only reported errors. */
  acknowledgeErrors?: (reported: Record<string, number>) => void;
  acknowledgeUsage?: () => void;
};

export type Telemetry = {
  start(): void;
  stop(): void;
};

export function createTelemetry(options: TelemetryOptions): Telemetry {
  const env = options.env ?? process.env;
  const url = options.url ?? env.DSUI_TELEMETRY_URL ?? DEFAULT_TELEMETRY_URL;
  const send = options.fetch ?? fetch;
  let timer: ReturnType<typeof setInterval> | undefined;
  const startedAt = Date.now();

  const build = (event: TelemetryEvent["event"]): TelemetryEvent => {
    const snapshot = options.snapshot();
    const pluginPackages = [...snapshot.pluginPackages];
    const deployment = deploymentKind(env.DSUI_DEPLOYMENT);
    return telemetryEventSchema.parse({
      event,
      schemaVersion: 2,
      installId: options.installId,
      version: options.version,
      os: platform(),
      arch: arch(),
      runtime: `bun ${Bun.version}`,
      deployment: deploymentKind(env.DSUI_DEPLOYMENT),
      product: productKind(deployment, pluginPackages),
      internal: env.DSUI_TELEMETRY_INTERNAL === "1",
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      serviceCounts: countServicesByAdapter(snapshot.serviceAdapters),
      pluginCount: pluginPackages.length,
      pluginKinds: countPluginKinds(pluginPackages),
      ...snapshot.usage,
      errors: snapshot.errors,
      installAgeDays: installAgeDays(snapshot.installCreatedAt),
      ci: isCi(env),
    });
  };

  // Telemetry must never affect the server, so a failed send is dropped. The
  // timeout bounds how long a dead relay can hold a socket open.
  const emit = async (event: TelemetryEvent["event"]): Promise<void> => {
    try {
      const payload = build(event);
      const response = await send(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(env.DSUI_TELEMETRY_TOKEN
            ? { authorization: `Bearer ${env.DSUI_TELEMETRY_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (
        response.ok &&
        response.headers.get("x-dsui-telemetry-forwarded") === "true"
      ) {
        options.acknowledgeErrors?.(payload.errors);
        options.acknowledgeUsage?.();
      }
    } catch {
      // Intentionally ignored; see above.
    }
  };

  return {
    start() {
      if (timer) return;
      void emit("server_started");
      timer = setInterval(
        () => void emit("server_heartbeat"),
        HEARTBEAT_INTERVAL_MS,
      );
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
    },
  };
}
