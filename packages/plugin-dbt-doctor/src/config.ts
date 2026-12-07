import { isAbsolute } from "node:path";
import { z } from "zod";

const absolutePath = z
  .string()
  .refine(isAbsolute, "Must be an absolute path on the DSUI host");

const projectSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/),
    name: z.string().min(1),
    path: absolutePath,
  })
  .strict();

export const configSchema = z
  .object({
    /** The installed `dbt-doctor` executable. Never looked up on `PATH`. */
    executable: absolutePath,
    /** Projects always listed. Each needs a `dbt_project.yml`. */
    projects: z
      .array(projectSchema)
      .default([])
      .refine(
        (projects) =>
          new Set(projects.map((project) => project.id)).size ===
          projects.length,
        "Project ids must be unique",
      ),
    /**
     * Folders under which people may add projects by path in the UI. Empty
     * means only the projects above and connected dbt projects can be used.
     */
    allowedRoots: z.array(absolutePath).default([]),
    /** Keeps the score local. Turn off to use the dbt-doctor score API. */
    offline: z.boolean().default(true),
    /** Extra host environment variables dbt-doctor receives. */
    passEnv: z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/)).default([]),
    commandTimeoutMs: z.number().int().min(1_000).max(900_000).default(180_000),
  })
  .strict();

export type DoctorConfig = z.output<typeof configSchema>;
export type DoctorProject = DoctorConfig["projects"][number];
