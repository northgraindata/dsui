/* Runs the script people copy, with a stand-in dbt, against a stand-in DSUI. */
import { expect, test } from "bun:test";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pushArtifact } from "../../../../../packages/adapter-dbt/src/routes";
import { pushScript } from "./ci-setup";

/* Read from the server's source: importing it would pull its types in here. */
async function routePrefix() {
  const source = await Bun.file(
    new URL(
      "../../../../../packages/server/src/routes/adapter-routes.ts",
      import.meta.url,
    ),
  ).text();
  const found = source.match(/ADAPTER_ROUTE_PREFIX = "([^"]+)"/)?.[1];
  if (!found) throw new Error("The server's adapter route prefix has moved");
  return found;
}

test("the push script sends each artifact to the route DSUI serves", async () => {
  const prefix = await routePrefix();
  const received: string[] = [];
  const bodies = new Map<string, string>();
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      bodies.set(
        new URL(request.url).pathname.split("/").at(-1) ?? "",
        await request.text(),
      );
      const path = new URL(request.url).pathname;
      received.push(
        `${request.method} ${path} ${request.headers.get("authorization")}`,
      );
      return new Response("{}", { status: 201 });
    },
  });
  const project = await mkdtemp(join(tmpdir(), "dsui-push-"));
  try {
    await mkdir(join(project, "target"));
    await mkdir(join(project, "bin"));
    await writeFile(join(project, "target/run_results.json"), "{}");
    // A dbt that writes what the real commands would.
    await writeFile(
      join(project, "bin/dbt"),
      '#!/bin/sh\ncase "$1" in\n  source) echo "{}" > target/sources.json; exit 1 ;;\n  docs) echo "{\\"generate\\":true}" > target/run_results.json; echo "{}" > target/manifest.json; echo "{}" > target/catalog.json ;;\nesac\n',
    );
    await chmod(join(project, "bin/dbt"), 0o755);
    await writeFile(join(project, "push.sh"), pushScript("analytics-dbt"));
    const child = Bun.spawn(["sh", "push.sh"], {
      cwd: project,
      env: {
        PATH: `${join(project, "bin")}:${process.env.PATH}`,
        DSUI_URL: `http://127.0.0.1:${server.port}`,
        DSUI_PUSH_TOKEN: "secret",
      },
    });
    expect(await child.exited).toBe(0);
    const route = (name: string) =>
      `${pushArtifact.method} ${prefix}/analytics-dbt${pushArtifact.path.replace(":name", name)} Bearer secret`;
    // The build's results arrive, not what docs generate left in their place.
    expect(bodies.get("run_results.json")).toBe("{}");
    // semantic_manifest.json was not written, so it is skipped.
    expect(received).toEqual(
      ["run_results.json", "sources.json", "manifest.json", "catalog.json"].map(
        route,
      ),
    );
  } finally {
    server.stop(true);
    await rm(project, { recursive: true, force: true });
  }
});
