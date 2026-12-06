import { realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import {
  PluginRequestError,
  type PluginStorage,
} from "@northgraindata/dsui-plugin-sdk";
import type { DexConfig, DexProject } from "./config.js";
import { database } from "./database.js";

export type ListedProject = DexProject & { removable: boolean };

/** The projects in `dsui.yaml`, then those people added in the UI. */
export function listProjects(
  config: DexConfig,
  storage: PluginStorage,
): ListedProject[] {
  const fixed = config.projects.map((project) => ({
    ...project,
    removable: false,
  }));
  const taken = new Set(fixed.map(({ id }) => id));
  const added = database(storage)
    .query("SELECT id, name, path FROM projects ORDER BY name")
    .all() as DexProject[];
  return [
    ...fixed,
    ...added
      .filter(({ id }) => !taken.has(id))
      .map((project) => ({ ...project, removable: true })),
  ];
}

export function findProject(
  config: DexConfig,
  storage: PluginStorage,
  projectId: string,
): DexProject {
  const project = listProjects(config, storage).find(
    (item) => item.id === projectId,
  );
  if (!project)
    throw new PluginRequestError(`Unknown Dex project "${projectId}"`, 404);
  return { id: project.id, name: project.name, path: project.path };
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

/**
 * Adds a project from the UI. A person may only name folders under the roots
 * the administrator allowed, and Dex must already be set up there: DSUI never
 * writes to a project.
 */
export async function addProject(
  config: DexConfig,
  storage: PluginStorage,
  input: { name: string; path: string },
): Promise<{ id: string }> {
  if (config.allowedRoots.length === 0)
    throw new PluginRequestError(
      "Adding projects here is turned off. Set allowedRoots in the Dex configuration.",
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
      "That folder is outside the places Dex may be used",
      403,
    );
  try {
    if (!(await stat(real)).isDirectory()) throw new Error("not a directory");
    await stat(join(real, ".dex", "config.yml"));
  } catch {
    throw new PluginRequestError(
      "Dex is not set up in that folder. Run `dex init` there first.",
      422,
    );
  }
  const existing = listProjects(config, storage);
  if (existing.some((project) => project.path === real))
    throw new PluginRequestError("That folder is already a project", 409);
  const taken = new Set(existing.map((project) => project.id));
  const base = slug(input.name) || "project";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  database(storage)
    .query("INSERT INTO projects (id, name, path) VALUES (?, ?, ?)")
    .run(id, input.name.trim(), real);
  return { id };
}

/** Forgets a project that was added here, with its runs and schedules. */
export function removeProject(
  config: DexConfig,
  storage: PluginStorage,
  projectId: string,
): void {
  const project = listProjects(config, storage).find(
    (item) => item.id === projectId,
  );
  if (!project)
    throw new PluginRequestError(`Unknown Dex project "${projectId}"`, 404);
  if (!project.removable)
    throw new PluginRequestError(
      "This project comes from the configuration file; remove it there.",
      409,
    );
  const db = database(storage);
  db.transaction(() => {
    db.query("DELETE FROM runs WHERE project_id = ?").run(projectId);
    db.query("DELETE FROM schedule_rules WHERE project_id = ?").run(projectId);
    db.query("DELETE FROM view_results WHERE project_id = ?").run(projectId);
    db.query("DELETE FROM settings WHERE key = ?").run(`streak:${projectId}`);
    db.query("DELETE FROM projects WHERE id = ?").run(projectId);
  }).immediate();
}
