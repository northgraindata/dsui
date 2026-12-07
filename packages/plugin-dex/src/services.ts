import { stat } from "node:fs/promises";
import { join } from "node:path";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";

/** The adapter id of the dbt connection in DSUI. */
const DBT_ADAPTER = "dbt";
const PAGE = 100;

const overviewSchema = z
  .object({
    method: z.string(),
    projectPath: z.string().min(1).optional(),
  })
  .passthrough();

export type DbtMethod = "local" | "cloud" | "push" | "unknown";

export type DbtService = {
  serviceId: string;
  name: string;
  iconUrl: string | null;
  method: DbtMethod;
  /** The project folder on this host. Only a local connection has one. */
  path: string | null;
  /** Why Dex cannot use this connection, when it cannot. */
  reason: string | null;
};

const REASONS = {
  cloud:
    "dbt Cloud keeps the project in your repository. There are no project files on this host for Dex to use.",
  push: "This connection only receives artifacts from your CI. There are no project files on this host for Dex to use.",
  unknown: "DSUI could not read how this dbt connection is set up.",
  notReady: "Dex is not set up in this folder. Run `dex init` there first.",
} as const;

type Catalog = Pick<PluginContext["services"], "list" | "queryResource">;

async function hasDexConfig(folder: string) {
  try {
    await stat(join(folder, ".dex", "config.yml"));
    return true;
  } catch {
    return false;
  }
}

/**
 * The dbt connections DSUI already has. Only a local connection names a folder
 * on this host, and Dex also needs to be set up in it.
 */
export async function detectDbtServices(
  services: Catalog,
): Promise<DbtService[]> {
  const found: DbtService[] = [];
  let cursor: string | undefined;
  do {
    const page = await services.list({ cursor, limit: PAGE });
    for (const service of page.items) {
      if (service.adapter !== DBT_ADAPTER) continue;
      found.push({
        ...(await describe(services, service.id, service.name)),
        iconUrl: service.iconUrl ?? null,
      });
    }
    cursor = page.nextCursor;
  } while (cursor);
  return found;
}

async function describe(
  services: Catalog,
  serviceId: string,
  name: string,
): Promise<Omit<DbtService, "iconUrl">> {
  try {
    const overview = overviewSchema.parse(
      await services.queryResource(serviceId, "overview", undefined),
    );
    if (overview.method === "local" && overview.projectPath) {
      const ready = await hasDexConfig(overview.projectPath);
      return {
        serviceId,
        name,
        method: "local",
        path: ready ? overview.projectPath : null,
        reason: ready ? null : REASONS.notReady,
      };
    }
    const method =
      overview.method === "cloud" || overview.method === "push"
        ? overview.method
        : "unknown";
    return { serviceId, name, method, path: null, reason: REASONS[method] };
  } catch {
    return {
      serviceId,
      name,
      method: "unknown",
      path: null,
      reason: REASONS.unknown,
    };
  }
}
