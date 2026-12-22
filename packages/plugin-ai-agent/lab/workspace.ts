// A stand-in workspace shaped like a real one, so the agent meets the same
// sizes and names locally that it meets in production. Nothing here talks to
// a real service.
import { Database } from "bun:sqlite";
import type { PluginContext } from "@northgraindata/dsui-plugin-sdk";
import { type Config, configSchema } from "../src/agent/model";

/** Real plugin icons are inline images of 3 to 9 KB. */
const icon = (seed: number) =>
  `data:image/webp;base64,${Buffer.from(Array.from({ length: 6000 }, (_, i) => (i * 31 + seed) % 251)).toString("base64")}`;

const services = [
  {
    id: "svc-347a453f-4caf-465f-8112-0e50a43f7dbc",
    name: "Lakehouse Airflow",
    adapterId: "airflow",
    iconUrl: icon(40),
  },
  {
    id: "svc-5b1c9e02-7d44-4a0e-9a60-2f7a1d2c8e11",
    name: "Lakehouse ClickHouse",
    adapterId: "clickhouse",
    iconUrl: icon(41),
  },
  {
    id: "svc-a93f0c17-31b8-4c52-8d3e-6c0f9a4b7d25",
    name: "Lakehouse dbt",
    adapterId: "dbt",
    iconUrl: icon(42),
  },
  {
    id: "svc-0e6d82b4-95a1-4f33-b7c9-1d8e5f3a2b60",
    name: "Lakehouse PostgreSQL",
    adapterId: "postgres",
    iconUrl: icon(43),
  },
];

const pluginNames = [
  "AI assistant",
  "AI employees",
  "AI diagnostics",
  "Code repositories",
  "Incidents",
  "Knowledge",
  "MCP",
  "Data monitors",
  "Notifications",
  "Ontology",
  "Timeline",
  "Auth",
];
const plugins = pluginNames.map((name, index) => ({
  id: name.toLowerCase().replaceAll(" ", "-"),
  name,
  version: "0.9.3",
  status: "ready" as const,
  iconUrl: icon(index),
}));

const quiet = () => undefined;

export type Recorded = { name: string; input: unknown };

/** A context whose services answer with small fixed data. `seen` lists every call the agent made. */
export function workspace(overrides: Record<string, unknown> = {}) {
  const seen: Recorded[] = [];
  const note = (name: string, input: unknown) => seen.push({ name, input });
  const db = new Database(":memory:");
  const context = {
    config: configSchema.parse({
      model: {
        provider: "openrouter",
        id: process.env.LAB_MODEL ?? "anthropic/claude-haiku-5.5",
        apiKey: process.env.OPENROUTER_API_KEY,
      },
      requestsPerMinute: 60,
      maxToolCalls: Number(process.env.LAB_MAX_CALLS ?? 30),
      timeoutSeconds: 300,
      ...overrides,
    }) as Config,
    storage: { openDatabase: () => db },
    access: {
      principal: () => ({ id: "lab" }),
      require: async () => undefined,
      runAs: async <T>(_role: string, run: () => Promise<T>) => run(),
    },
    services: {
      list: async () => ({ items: services }),
      get: async (id: string) =>
        services.find((item) => item.id === id) ?? null,
      listActions: async (id: string) => {
        note("listActions", id);
        return [
          {
            id: "trigger-dag",
            permission: "execute",
            inputSchema: { type: "object" },
          },
        ];
      },
      listResources: async (id: string) => {
        note("listResources", id);
        return [
          { id: "overview", inputSchema: { type: "object" } },
          { id: "runs", inputSchema: { type: "object" } },
        ];
      },
      queryResource: async (id: string, resource: string, input: unknown) => {
        note("queryResource", { id, resource, input });
        if (resource === "runs")
          return {
            runs: [
              { day: "2026-12-15", succeeded: 12, failed: 1 },
              { day: "2026-12-16", succeeded: 11, failed: 0 },
              { day: "2026-12-17", succeeded: 9, failed: 4 },
              { day: "2026-12-18", succeeded: 12, failed: 0 },
              { day: "2026-12-19", succeeded: 10, failed: 2 },
              { day: "2026-12-20", succeeded: 12, failed: 0 },
              { day: "2026-12-21", succeeded: 8, failed: 3 },
            ],
          };
        return { status: "ok", note: "lab data" };
      },
      executeAction: async (id: string, action: string, input: unknown) => {
        note("executeAction", { id, action, input });
        return { started: true };
      },
      probe: async () => null,
    },
    plugins: {
      list: async () => plugins,
      get: async (id: string) => plugins.find((item) => item.id === id) ?? null,
      listActions: async () => [],
      listResources: async () => [],
      queryResource: async () => ({}),
      executeAction: async () => ({}),
    },
    events: { read: async () => ({ items: [], cursor: "", hasMore: false }) },
    jobs: { enqueue: async () => ({}) },
    logger: {
      info: quiet,
      warn: (...args: unknown[]) => console.error("warn", ...args),
      error: quiet,
      debug: quiet,
    },
  } as unknown as PluginContext<Config>;
  return {
    context,
    seen,
    serviceCount: services.length,
    pluginCount: plugins.length,
  };
}
