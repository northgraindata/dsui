/* Invented readings, shaped like what the plugin samples. */
import { ago } from "../shared/time";

export type HostState = "calm" | "disk" | "load" | "empty";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const wanted = stored("dsui-prototype-host-state");
export const state: HostState =
  wanted === "disk" || wanted === "load" || wanted === "empty"
    ? wanted
    : "calm";

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;
const busy = state === "load";
const full = state === "disk";

export const host = {
  cores: 8,
  load: busy ? [14.2, 11.8, 7.4] : [1.9, 2.3, 2.1],
  memoryUsed: (busy ? 29.6 : 12.4) * GiB,
  memoryTotal: 32 * GiB,
  processMemory: (busy ? 612 : 184) * MiB,
  processUptime: "6d 4h",
  hostUptime: "41d 12h",
};

export const volumes = [
  {
    mount: "Data",
    path: "/var/lib/dsui",
    used: (full ? 189 : 71) * GiB,
    total: 200 * GiB,
  },
  { mount: "Temporary files", path: "/tmp", used: 6 * GiB, total: 50 * GiB },
  {
    mount: "Warehouse",
    path: "/data/warehouse",
    used: (full ? 412 : 388) * GiB,
    total: 500 * GiB,
  },
];

export const windows = ["5m", "1h", "24h", "7d"] as const;
export type Window = (typeof windows)[number];
/** Seconds each window spans. */
export const spans: Record<Window, number> = {
  "5m": 300,
  "1h": 3600,
  "24h": 86_400,
  "7d": 604_800,
};
export type Metric = "cpu" | "memory" | "disk";

/** A reading at a moment: steady waves, so a new point continues the line. */
export function level(metric: Metric, time: number, now: number): number {
  if (state === "empty") return Number.NaN;
  const wave =
    Math.sin(time / 23_000) * 0.5 +
    Math.sin(time / 7_100) * 0.3 +
    Math.sin(time / 3_100) * 0.2;
  // The trouble builds up over the last quarter of an hour.
  const rise = Math.max(0, 1 - (now - time) / 900_000);
  if (metric === "cpu") return 2 + wave + (busy ? rise * 12 : 0);
  if (metric === "memory")
    return Math.min(97, 39 + wave * 3 + (busy ? rise * 54 : 0));
  return full ? 72 + rise * 22 : 36 + wave * 0.4;
}

export const processes =
  state === "empty"
    ? []
    : [
        ["dbt", "analytics-dbt", 48213, busy ? 342 : 3.1, busy ? 2140 : 212],
        ["postgresql", "orders-db", 48107, busy ? 88 : 0.4, 96],
        ["clickhouse", "events", 47992, busy ? 61 : 1.2, 134],
        ["airflow", "airflow-prod", 47880, 0.8, 118],
        ["duckdb", "scratch", 47771, 0, 74],
      ].map(([adapter, service, pid, cpu, ram]) => ({
        adapter: String(adapter),
        service: String(service),
        pid: Number(pid),
        cpu: Number(cpu),
        ram: Number(ram) * MiB,
      }));

export const activity =
  state === "empty"
    ? []
    : [
        [
          2,
          "dbt",
          "analytics-dbt",
          "Action: build",
          busy ? 412000 : 38400,
          busy ? "active" : "success",
        ],
        [
          6,
          "clickhouse",
          "events",
          "Resource: slow-queries",
          busy ? 21800 : 840,
          "success",
        ],
        [9, "postgresql", "orders-db", "Resource: tables", 126, "success"],
        [14, "airflow", "airflow-prod", "Resource: dag-runs", 612, "success"],
        [21, "duckdb", "scratch", "Action: run-query", 9400, "error"],
        [33, "postgresql", "orders-db", "Health check", 18, "success"],
        [48, "clickhouse", "events", "Health check", 22, "success"],
      ].map(([minutes, adapter, service, kind, took, outcome]) => ({
        id: `${adapter}-${minutes}`,
        at: ago(Number(minutes)),
        adapter: String(adapter),
        service: String(service),
        kind: String(kind),
        took: Number(took),
        outcome: String(outcome),
      }));
