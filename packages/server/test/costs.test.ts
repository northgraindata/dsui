import { afterEach, expect, test } from "bun:test";
import { AdapterHostClient } from "../src/adapters/host";
import { RemoteBackend } from "../src/adapters/loader";
import { createOperationDiagnostics } from "../src/diagnostics/operations";

const hostPath = new URL("../src/adapter-host.ts", import.meta.url).pathname;
const bundle = new URL("./fixtures/costs-adapter.ts", import.meta.url).pathname;

const hosts: AdapterHostClient[] = [];
afterEach(async () => {
  await Promise.all(hosts.splice(0).map((host) => host.close()));
});

function host() {
  const client = new AdapterHostClient({
    command: process.execPath,
    args: [hostPath, "--bundle", bundle],
    timeoutMs: 10_000,
  });
  hosts.push(client);
  return client;
}

const backend = () =>
  new RemoteBackend(host(), "costs-fixture", [
    { id: "memory", requestConcurrency: "parallel", contextIdleTimeoutMs: 0 },
  ]);
const memory = (mode: string) => ({ method: "memory", mode });
const range = { from: "2026-12-01", to: "2026-12-07" };
const options = { timeoutMs: 10_000 };

test("an adapter announces that it reports costs", async () => {
  const described = (await host().request({ method: "describe" })) as {
    capabilities: string[];
  };
  expect(described.capabilities).toEqual(["costs"]);
});

test("usage, workloads and absent findings cross the isolated host", async () => {
  const costs = backend();
  expect(
    await costs.readCosts(memory("ok"), "usage", range, options),
  ).toMatchObject({ status: "ok", records: [{ quantity: 5 }] });
  expect(
    await costs.readCosts(
      memory("ok"),
      "workloads",
      { range, limit: 5 },
      options,
    ),
  ).toHaveLength(1);
  expect(await costs.readCosts(memory("ok"), "findings", {}, options)).toEqual(
    [],
  );
});

test("a missing setting is an answer and a bad record is an error", async () => {
  const costs = backend();
  expect(
    await costs.readCosts(memory("unconfigured"), "usage", range, options),
  ).toMatchObject({ status: "not-configured", missing: ["Billing key"] });
  await expect(
    costs.readCosts(memory("invalid"), "usage", range, options),
  ).rejects.toThrow();
});

test("the registry's diagnostics wrapper keeps cost reads", async () => {
  const wrapped = createOperationDiagnostics().wrap("costs-fixture", backend());
  expect(
    await wrapped.readCosts?.(memory("ok"), "usage", range, options),
  ).toMatchObject({ status: "ok" });
});
