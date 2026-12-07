import { expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { configSchema } from "../../plugin-dbt-doctor/src/config";
import {
  doctorArguments,
  doctorEnvironment,
} from "../../plugin-dbt-doctor/src/doctor";
import { executeScan } from "../../plugin-dbt-doctor/src/jobs";
import {
  addProjectByPath,
  addProjectFromService,
  listProjects,
  removeProject,
  resolveProject,
} from "../../plugin-dbt-doctor/src/projects";
import {
  createScan,
  interruptScans,
  listScans,
  readScan,
  trendOf,
} from "../../plugin-dbt-doctor/src/scans";
import {
  claimDue,
  readSchedules,
  saveSchedule,
} from "../../plugin-dbt-doctor/src/schedules";
import { detectDbtServices } from "../../plugin-dbt-doctor/src/services";
import { createPluginStorage } from "../src/plugins/storage";

const fixture = join(import.meta.dir, "fixtures", "dbt-doctor", "report.json");

type Overviews = Record<string, unknown>;
function catalog(overviews: Overviews) {
  const items = Object.keys(overviews).map((id) => ({
    id,
    name: `Service ${id}`,
    adapter: "dbt",
    managedBy: "configuration" as const,
  }));
  return {
    list: async () => ({
      items: [
        ...items,
        {
          id: "wh",
          name: "Warehouse",
          adapter: "snowflake",
          managedBy: "configuration" as const,
        },
      ],
    }),
    queryResource: async (id: string) => {
      const value = overviews[id];
      if (value instanceof Error) throw value;
      return value;
    },
  };
}

async function setup() {
  const root = await mkdtemp(
    join(await realpath(tmpdir()), "dsui-dbt-doctor-"),
  );
  const project = join(root, "project");
  await mkdir(project);
  await writeFile(join(project, "dbt_project.yml"), "name: shop\n");
  const executable = join(root, "dbt-doctor");
  await writeFile(executable, `#!/bin/sh\ncat '${fixture}'\n`, { mode: 0o700 });
  return { root, project, executable };
}

test("dbt Doctor never reads git, never asks for prompts and stays offline by default", () => {
  const config = configSchema.parse({ executable: "/bin/dbt-doctor" });
  const args = doctorArguments("/p", config);
  expect(args).toEqual([
    "/p",
    "--json",
    "--full",
    "--fail-on",
    "none",
    "--offline",
  ]);
  expect(doctorArguments("/p", { offline: false })).not.toContain("--offline");
  expect(
    doctorEnvironment(["WAREHOUSE"], {
      PATH: "/bin",
      SECRET: "x",
      WAREHOUSE: "w",
    }),
  ).toEqual({
    DO_NOT_TRACK: "1",
    DBT_SEND_ANONYMOUS_USAGE_STATS: "false",
    PATH: "/bin",
    WAREHOUSE: "w",
  });
});

test("a scan stores the real report and reads it back grouped", async () => {
  const { root, project, executable } = await setup();
  const storage = createPluginStorage(root, "dbt-doctor");
  try {
    const config = configSchema.parse({
      executable,
      projects: [{ id: "shop", name: "Shop", path: project }],
    });
    const services = catalog({});
    const scanId = createScan(storage, "shop");
    expect(() => createScan(storage, "shop")).toThrow();
    await executeScan({
      config,
      context: { storage, services: services as never },
      scanId,
      projectId: "shop",
    });
    const [summary] = listScans(storage, "shop");
    expect(summary).toMatchObject({
      status: "done",
      score: 36,
      label: "Critical",
      errors: 2,
      warnings: 4,
      files: 3,
    });
    const detail = readScan(storage, "shop");
    expect(detail?.rules[0]).toMatchObject({
      id: "dbt-doctor/no-select-star",
      severity: "error",
      count: 2,
      files: 2,
      category: "SQL Quality",
    });
    expect(detail?.filesByCount[0]?.errors).toBeGreaterThan(0);
    expect(detail?.diagnostics).toHaveLength(6);
    expect(detail?.project?.name).toBe("shop");
    expect(trendOf(storage, "shop")).toEqual([36]);
    expect(readScan(storage, "other")).toBeNull();
  } finally {
    storage.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("a failing executable ends the scan with a message and frees the project", async () => {
  const { root, project } = await setup();
  const storage = createPluginStorage(root, "dbt-doctor");
  try {
    const executable = join(root, "broken");
    await writeFile(executable, "#!/bin/sh\necho 'not json'\n", {
      mode: 0o700,
    });
    const config = configSchema.parse({
      executable,
      projects: [{ id: "shop", name: "Shop", path: project }],
    });
    const scanId = createScan(storage, "shop");
    await executeScan({
      config,
      context: { storage, services: catalog({}) as never },
      scanId,
      projectId: "shop",
    });
    expect(listScans(storage, "shop")[0]).toMatchObject({
      status: "failed",
      message: "dbt Doctor did not print a JSON report",
    });
    const next = createScan(storage, "shop");
    interruptScans(storage, "Restarted");
    expect(listScans(storage, "shop")[0]).toMatchObject({
      id: next,
      status: "failed",
      message: "Restarted",
    });
  } finally {
    storage.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("connected dbt projects: only a local connection can be scanned", async () => {
  const { root, project, executable } = await setup();
  const storage = createPluginStorage(root, "dbt-doctor");
  try {
    const config = configSchema.parse({ executable });
    const services = catalog({
      local: { method: "local", projectPath: project },
      cloud: { method: "cloud", accountId: "1" },
      push: { method: "push" },
      broken: new Error("unreachable"),
    });
    const found = await detectDbtServices(services as never);
    expect(
      found.map((item) => [item.serviceId, item.method, item.path !== null]),
    ).toEqual([
      ["local", "local", true],
      ["cloud", "cloud", false],
      ["push", "push", false],
      ["broken", "unknown", false],
    ]);
    expect(found.find((item) => item.serviceId === "cloud")?.reason).toContain(
      "dbt Cloud",
    );
    await expect(
      addProjectFromService(config, storage, services as never, "cloud"),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      addProjectFromService(config, storage, services as never, "missing"),
    ).rejects.toMatchObject({ status: 404 });
    const { id } = await addProjectFromService(
      config,
      storage,
      services as never,
      "local",
    );
    await expect(
      addProjectFromService(config, storage, services as never, "local"),
    ).rejects.toMatchObject({ status: 409 });
    const [listed] = listProjects(config, storage);
    expect(listed).toMatchObject({ id, source: "dbt", serviceId: "local" });
    // The folder follows the connection on every use.
    expect(
      await resolveProject(listed as never, services as never),
    ).toHaveProperty("root");
    const moved = catalog({ local: { method: "cloud" } });
    expect(
      await resolveProject(listed as never, moved as never),
    ).toHaveProperty("unavailable");
    removeProject(config, storage, id);
    expect(listProjects(config, storage)).toEqual([]);
  } finally {
    storage.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("adding by folder needs allowedRoots, a real dbt project and stays inside the roots", async () => {
  const { root, project, executable } = await setup();
  const storage = createPluginStorage(root, "dbt-doctor");
  try {
    const closed = configSchema.parse({ executable });
    await expect(
      addProjectByPath(closed, storage, { name: "Shop", path: project }),
    ).rejects.toMatchObject({ status: 403 });
    const config = configSchema.parse({ executable, allowedRoots: [project] });
    await expect(
      addProjectByPath(config, storage, { name: "Out", path: root }),
    ).rejects.toMatchObject({ status: 403 });
    const empty = join(project, "empty");
    await mkdir(empty);
    await expect(
      addProjectByPath(config, storage, { name: "Empty", path: empty }),
    ).rejects.toMatchObject({ status: 422 });
    const { id } = await addProjectByPath(config, storage, {
      name: "Shop",
      path: project,
    });
    expect(id).toBe("shop");
    await expect(
      addProjectByPath(config, storage, { name: "Again", path: project }),
    ).rejects.toMatchObject({ status: 409 });
  } finally {
    storage.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("a schedule claims a project once per interval and can be turned off", async () => {
  const { root } = await setup();
  const storage = createPluginStorage(root, "dbt-doctor");
  try {
    const known = new Set(["shop"]);
    const start = Date.now();
    saveSchedule(storage, "shop", 60, start);
    expect(claimDue(storage, known, start + 59 * 60_000)).toEqual([]);
    expect(claimDue(storage, known, start + 61 * 60_000)).toEqual(["shop"]);
    // Claimed again only one interval after the claim, however long the host was off.
    expect(claimDue(storage, known, start + 62 * 60_000)).toEqual([]);
    expect(readSchedules(storage).get("shop")?.intervalMinutes).toBe(60);
    // A schedule for a project that is gone never starts a scan.
    saveSchedule(storage, "gone", 15, start);
    expect(claimDue(storage, known, start + 24 * 3_600_000)).toEqual(["shop"]);
    saveSchedule(storage, "shop", 0);
    expect(readSchedules(storage).has("shop")).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
