import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { z } from "zod";
import type { DetectedService } from "./contract.js";

/** The adapter id of the dbt connection in DSUI. */
const DBT_ADAPTER = "dbt";
const PAGE = 100;

const overviewSchema = z
  .object({
    method: z.string(),
    projectPath: z.string().min(1).optional(),
  })
  .passthrough();

export type DbtService = {
  serviceId: string;
  name: string;
  iconUrl: string | null;
  method: DetectedService["method"];
  /** The project folder on this host. Only a local connection has one. */
  path: string | null;
  reason: string | null;
};

const REASONS = {
  cloud:
    "dbt Cloud keeps the project in your repository. There are no project files on this host to scan.",
  push: "This connection only receives artifacts from your CI. There are no project files on this host to scan.",
  unknown: "DSUI could not read how this dbt connection is set up.",
} as const;

type Catalog = Pick<PluginContext["services"], "list" | "queryResource">;

/**
 * The dbt connections DSUI already has. Only a local connection names a folder
 * on this host, so only it can be scanned; the others say why they cannot.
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
    if (overview.method === "local" && overview.projectPath)
      return {
        serviceId,
        name,
        method: "local",
        path: overview.projectPath,
        reason: null,
      };
    const method =
      overview.method === "cloud" || overview.method === "push"
        ? overview.method
        : "unknown";
    return {
      serviceId,
      name,
      method,
      path: null,
      reason: REASONS[method],
    };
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

/** One connection, read again each time so a moved project is followed. */
export async function dbtServicePath(
  services: Catalog,
  serviceId: string,
): Promise<DbtService | null> {
  const all = await detectDbtServices(services);
  return all.find((service) => service.serviceId === serviceId) ?? null;
}
