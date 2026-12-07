/* Invented checks, shaped like the plugin's fleet and service contracts. */
import { seeded } from "../shared/format";
import { ago } from "../shared/time";

export type FleetState = "calm" | "outage" | "new";
export type Health = "healthy" | "warning" | "unavailable" | "unknown";

const stored = (key: string) => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const wanted = stored("dsui-prototype-health-state");
export const state: FleetState =
  wanted === "calm" || wanted === "new" ? wanted : "outage";

export const BASE = "/plugins/health";
export const servicePath = (id: string) => `${BASE}/services/${id}`;

export interface Bucket {
  id: string;
  at: Date;
  health: Health | "maintenance" | null;
  latencyMs: number | null;
}

export interface Check {
  id: string;
  label: string;
  ok: boolean;
  detail?: string;
}

export interface Service {
  id: string;
  name: string;
  adapter: string;
  health: Health;
  since: Date | null;
  detail?: string;
  latencyMs?: number;
  score?: number;
  availability7d: number | null;
  maintenance: boolean;
  checks: Check[];
}

const list: [string, string, string, number, number][] = [
  ["orders-db", "Orders database", "postgresql", 24, 99.98],
  ["analytics-dbt", "Analytics dbt", "dbt", 380, 99.71],
  ["events", "Events warehouse", "clickhouse", 41, 98.4],
  ["airflow-prod", "Airflow", "airflow", 212, 96.12],
  ["lake", "Data lake", "s3", 96, 100],
  ["warehouse", "Snowflake", "snowflake", 640, 99.9],
  ["scratch", "Scratch DuckDB", "duckdb", 2, 100],
  ["assets", "Dagster", "dagster", 148, 99.4],
];

const troubled: Record<string, Partial<Service>> = state === "outage"
  ? {
      "airflow-prod": {
        health: "unavailable",
        since: ago(47),
        detail: "Scheduler heartbeat missing for 47 minutes",
        score: 20,
        checks: [
          { id: "api", label: "API answers", ok: true },
          {
            id: "scheduler",
            label: "Scheduler heartbeat",
            ok: false,
            detail: "Last heartbeat 47 minutes ago",
          },
          { id: "metadata", label: "Metadata database", ok: true },
        ],
      },
      events: {
        health: "warning",
        since: ago(12),
        detail: "Replica lag above 30 seconds",
        score: 72,
        checks: [
          { id: "connect", label: "Connection", ok: true },
          {
            id: "replicas",
            label: "Replicas in sync",
            ok: false,
            detail: "replica-2 is 44 seconds behind",
          },
        ],
      },
      warehouse: { maintenance: true },
    }
  : {};

export const services: Service[] = list.map(
  ([id, name, adapter, latency, availability]) => {
    const fresh = state === "new";
    return {
      id,
      name,
      adapter,
      health: fresh ? "unknown" : "healthy",
      since: fresh ? null : ago(60 * 24 * 3),
      latencyMs: fresh ? undefined : latency,
      score: fresh ? undefined : 100,
      availability7d: fresh ? null : state === "calm" ? 100 : availability,
      maintenance: false,
      checks: fresh
        ? []
        : [
            { id: "connect", label: "Connection", ok: true },
            { id: "read", label: "Metadata readable", ok: true },
          ],
      ...troubled[id],
    };
  },
);

export const serviceById = new Map(services.map((item) => [item.id, item]));

/** Worst first, as the plugin orders them. */
const order: Record<Health, number> = {
  unavailable: 0,
  warning: 1,
  unknown: 2,
  healthy: 3,
};
export const worstFirst = [...services].sort(
  (a, b) => order[a.health] - order[b.health] || a.name.localeCompare(b.name),
);

/** One bucket a day or an hour, oldest first. */
export function history(
  service: Service,
  count: number,
  hours: number,
): Bucket[] {
  const random = seeded(`${service.id}-${count}`);
  return Array.from({ length: count }, (_, index) => {
    const last = index >= count - (service.health === "healthy" ? 0 : 1);
    const blip = index < count - 1 && random() > (state === "calm" ? 1 : 0.965);
    const health =
      service.health === "unknown"
        ? null
        : last
          ? service.health
          : blip
            ? random() > 0.5
              ? "warning"
              : "unavailable"
            : "healthy";
    return {
      id: `${service.id}-${index}`,
      at: ago((count - 1 - index) * hours * 60),
      health,
      latencyMs: health
        ? Math.round((service.latencyMs ?? 80) * (0.8 + random() * 0.5))
        : null,
    };
  });
}

export interface Outage {
  id: string;
  serviceId: string;
  severity: "warning" | "unavailable";
  summary: string;
  startedAt: Date;
  endedAt: Date | null;
}

export const outages: Outage[] =
  state === "new"
    ? []
    : [
        ...(state === "outage"
          ? ([
              [
                "o-1",
                "airflow-prod",
                "unavailable",
                "Scheduler heartbeat missing",
                47,
                null,
              ],
              [
                "o-2",
                "events",
                "warning",
                "Replica lag above 30 seconds",
                12,
                null,
              ],
            ] as const)
          : []),
        [
          "o-3",
          "airflow-prod",
          "unavailable",
          "API did not answer",
          60 * 26,
          60 * 26 - 9,
        ],
        [
          "o-4",
          "airflow-prod",
          "warning",
          "Metadata database slow",
          60 * 98,
          60 * 97,
        ],
        [
          "o-5",
          "events",
          "unavailable",
          "Connection refused",
          60 * 142,
          60 * 141,
        ],
        [
          "o-6",
          "analytics-dbt",
          "warning",
          "Last run over its time limit",
          60 * 51,
          60 * 50,
        ],
      ].map((row) => {
        const [id, serviceId, severity, summary, started, ended] = row as [
          string,
          string,
          "warning" | "unavailable",
          string,
          number,
          number | null,
        ];
        return {
          id,
          serviceId,
          severity,
          summary,
          startedAt: ago(started),
          endedAt: ended === null ? null : ago(ended),
        };
      });

/** Availability and response percentiles, per window of days. */
export function ranges(service: Service) {
  const base = service.latencyMs ?? 80;
  const share = service.availability7d ?? 100;
  return [
    {
      days: 1,
      availability: Math.min(
        100,
        share - (service.health === "unavailable" ? 3 : 0),
      ),
      p50: base,
      p95: base * 2.1,
      p99: base * 3.4,
    },
    { days: 7, availability: share, p50: base, p95: base * 2.3, p99: base * 4 },
    {
      days: 30,
      availability: Math.min(100, share + 0.3),
      p50: base * 0.95,
      p95: base * 2,
      p99: base * 3.6,
    },
    {
      days: 90,
      availability: Math.min(100, share + 0.4),
      p50: base * 0.9,
      p95: base * 1.9,
      p99: base * 3.2,
    },
  ];
}

export const SLO_TARGET = 99.5;
