import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AdapterBackend } from "../src/adapters/types";
import { createRuntime } from "../src/app";

let root: string | undefined;
let runtime: ReturnType<typeof createRuntime> | undefined;

afterEach(async () => {
  await runtime?.close();
  if (root) await rm(root, { recursive: true, force: true });
});

const unsupported = () => Promise.reject(new Error("not used in this test"));

test("a refresh measures health again instead of repeating the last one", async () => {
  let status: "healthy" | "unavailable" = "healthy";
  const backend: AdapterBackend = {
    validateConnection: (connection) => connection,
    checkHealth: () =>
      Promise.resolve({
        status,
        score: status === "healthy" ? 100 : 0,
        checks: [],
        checkedAt: new Date().toISOString(),
      }),
    renderPage: unsupported,
    executeResource: unsupported,
    executeAction: unsupported,
    executeJob: unsupported,
    executeRoute: unsupported,
  };
  root = await mkdtemp(join(tmpdir(), "dsui-health-refresh-"));
  runtime = createRuntime({
    dataDir: join(root, "state"),
    config: { services: [{ id: "svc", adapter: "fake", connection: {} }] },
  });
  await runtime.refreshConfig();
  runtime.registry.register({
    id: "fake",
    metadata: { id: "fake", name: "Fake", version: "1.0.0" },
    catalog: {
      resources: [],
      actions: [],
      pages: [],
      components: [],
      jobs: [],
      signals: [],
      routes: [],
    },
    backend,
  });
  const started = runtime;
  const health = async (query = "") => {
    const response = await started.app.request(`/api/v1/services${query}`);
    const [service] = (await response.json()) as { health: string }[];
    return service?.health;
  };

  expect(await health()).toBe("healthy");
  status = "unavailable";
  // An ordinary read is quick and repeats the recent measurement.
  expect(await health()).toBe("healthy");
  expect(await health("?refresh=true")).toBe("unavailable");
});
