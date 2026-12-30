import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "dsui-doctor-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

test("doctor checks adapters without touching the build a running server uses", async () => {
  const served = join(dir, "adapters", "build", "example", "src", "dist");
  await mkdir(served, { recursive: true });
  await writeFile(join(served, "adapter.mjs"), "the running build");
  const config = join(dir, "dsui.yaml");
  await writeFile(
    config,
    `adapters:\n  example:\n    source: local\n    path: ${resolve(import.meta.dir, "../../../examples/example-adapter")}\nservices: []\n`,
  );

  const doctor = Bun.spawn(
    [
      process.execPath,
      resolve(import.meta.dir, "../src/main.ts"),
      "doctor",
      "--json",
    ],
    {
      env: { ...process.env, DSUI_CONFIG: config, DSUI_DATA_DIR: dir },
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  const report = await new Response(doctor.stdout).text();

  expect(await doctor.exited, report).toBe(0);
  expect(await readFile(join(served, "adapter.mjs"), "utf8")).toBe(
    "the running build",
  );
  // Its own build is removed once the check is done.
  expect(
    (await readdir(join(dir, "adapters"))).filter((name) => name !== "build"),
  ).toEqual([]);
}, 120_000);
