import { realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import {
  type PluginContext,
  PluginRequestError,
  type PluginStorage,
} from "@northgraindata/dsui-plugin-sdk";
import type { DoctorConfig } from "./config.js";
import type { ProjectOverview } from "./contract.js";
import { database } from "./database.js";
import { dbtServicePath } from "./services.js";

export type StoredProject = {
  id: string;
  name: string;
  path: string;
  serviceId: string | null;
  source: ProjectOverview["source"];
  removable: boolean;
};

type Row = {
  id: string;
  name: string;
  path: string;
  service_id: string | null;
};

/** The projects in `dsui.yaml`, then those people added or linked in the UI. */
export function listProjects(
  config: DoctorConfig,
  storage: PluginStorage,
): StoredProject[] {
  const fixed: StoredProject[] = config.projects.map((project) => ({
    ...project,
    serviceId: null,
    source: "config",
    removable: false,
  }));
  const taken = new Set(fixed.map(({ id }) => id));
  const rows = database(storage)
    .query("SELECT id, name, path, service_id FROM projects ORDER BY name")
    .all() as Row[];
  return [
    ...fixed,
    ...rows
      .filter(({ id }) => !taken.has(id))
      .map(
        (row): StoredProject => ({
          id: row.id,
          name: row.name,
          path: row.path,
          serviceId: row.service_id,
          source: row.service_id ? "dbt" : "added",
          removable: true,
        }),
      ),
  ];
}

export function findProject(
  config: DoctorConfig,
  storage: PluginStorage,
  projectId: string,
): StoredProject {
  const project = listProjects(config, storage).find(
    (item) => item.id === projectId,
  );
  if (!project)
    throw new PluginRequestError(
      `Unknown dbt Doctor project "${projectId}"`,
      404,
    );
  return project;
}

type ServiceContext = Pick<PluginContext["services"], "list" | "queryResource">;

/**
 * The folder to scan, resolved on every use. A project that follows a dbt
 * connection takes its folder from that connection each time, so a moved or
 * replaced connection can never leave a scan pointing somewhere old.
 */
export async function resolveProject(
  project: StoredProject,
  services: ServiceContext,
): Promise<{ root: string } | { unavailable: string }> {
  let path = project.path;
  if (project.serviceId) {
    const service = await dbtServicePath(services, project.serviceId);
    if (!service)
      return {
        unavailable: "The dbt connection this project follows is gone.",
      };
    if (!service.path)
      return { unavailable: service.reason ?? "This connection has no files." };
    path = service.path;
  }
  try {
    const root = await realpath(path);
    if (!(await stat(root)).isDirectory()) throw new Error("not a directory");
    await stat(join(root, "dbt_project.yml"));
    return { root };
  } catch {
    return { unavailable: "No dbt_project.yml was found in this folder." };
  }
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/^[^a-z]+/, "")
    .slice(0, 40);

async function insideRoots(path: string, roots: readonly string[]) {
  const real = await realpath(path);
  for (const root of roots) {
    try {
      const allowed = await realpath(root);
      if (real === allowed || real.startsWith(`${allowed}${sep}`)) return real;
    } catch {
      // A root that is gone allows nothing.
    }
  }
  return undefined;
}

function uniqueId(name: string, taken: Set<string>): string {
  const base = slug(name) || "project";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * Adds a project by folder. A person may only name folders under the roots the
 * administrator allowed, and the folder must already be a dbt project: DSUI
 * only reads it.
 */
export async function addProjectByPath(
  config: DoctorConfig,
  storage: PluginStorage,
  input: { name: string; path: string },
): Promise<{ id: string }> {
  if (config.allowedRoots.length === 0)
    throw new PluginRequestError(
      "Adding a folder here is turned off. Set allowedRoots in the dbt Doctor configuration, or link a connected dbt project.",
      403,
    );
  let real: string | undefined;
  try {
    real = await insideRoots(input.path, config.allowedRoots);
  } catch {
    throw new PluginRequestError("That folder does not exist", 422);
  }
  if (!real)
    throw new PluginRequestError(
      "That folder is outside the places dbt Doctor may scan",
      403,
    );
  try {
    await stat(join(real, "dbt_project.yml"));
  } catch {
    throw new PluginRequestError(
      "That folder has no dbt_project.yml, so it is not a dbt project.",
      422,
    );
  }
  const existing = listProjects(config, storage);
  if (existing.some((project) => project.path === real))
    throw new PluginRequestError("That folder is already a project", 409);
  const id = uniqueId(input.name, new Set(existing.map(({ id }) => id)));
  database(storage)
    .query(
      "INSERT INTO projects (id, name, path, service_id) VALUES (?, ?, ?, NULL)",
    )
    .run(id, input.name.trim(), real);
  return { id };
}

/** Links a connected local dbt project. The folder is read from it on every scan. */
export async function addProjectFromService(
  config: DoctorConfig,
  storage: PluginStorage,
  services: ServiceContext,
  serviceId: string,
): Promise<{ id: string }> {
  const service = await dbtServicePath(services, serviceId);
  if (!service)
    throw new PluginRequestError("That dbt connection does not exist", 404);
  if (!service.path)
    throw new PluginRequestError(
      service.reason ?? "That connection has no project files",
      422,
    );
  const existing = listProjects(config, storage);
  if (existing.some((project) => project.serviceId === serviceId))
    throw new PluginRequestError("That connection is already a project", 409);
  const id = uniqueId(
    service.name,
    new Set(existing.map((project) => project.id)),
  );
  database(storage)
    .query(
      "INSERT INTO projects (id, name, path, service_id) VALUES (?, ?, '', ?)",
    )
    .run(id, service.name, serviceId);
  return { id };
}

/** Forgets a project that was added here, with its scans. */
export function removeProject(
  config: DoctorConfig,
  storage: PluginStorage,
  projectId: string,
): void {
  const project = findProject(config, storage, projectId);
  if (!project.removable)
    throw new PluginRequestError(
      "This project comes from the configuration file; remove it there.",
      409,
    );
  const db = database(storage);
  db.transaction(() => {
    db.query("DELETE FROM scans WHERE project_id = ?").run(projectId);
    db.query("DELETE FROM schedules WHERE project_id = ?").run(projectId);
    db.query("DELETE FROM projects WHERE id = ?").run(projectId);
  }).immediate();
}
