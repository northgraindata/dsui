import { Strip } from "../shared/strip";
import { stamp } from "../shared/time";
import { type Bucket, type Health, history, type Service } from "./data";

export const healthNames: Record<Health, string> = {
  healthy: "Healthy",
  warning: "Warning",
  unavailable: "Unavailable",
  unknown: "Not checked yet",
};

/* The names the shared styles color by. */
export const tones: Record<string, string> = {
  healthy: "success",
  warning: "up_for_retry",
  unavailable: "failed",
  maintenance: "running",
  unknown: "none",
};

export const percent = (value: number | null) =>
  value === null ? "-" : `${value.toFixed(value === 100 ? 0 : 2)}%`;

export function State({
  health,
  maintenance = false,
}: {
  health: Health;
  maintenance?: boolean;
}) {
  return (
    <span
      className="hl-state"
      data-state={maintenance ? tones.maintenance : tones[health]}
    >
      {maintenance ? "Maintenance" : healthNames[health]}
    </span>
  );
}

const markOf = (bucket: Bucket) => ({
  id: bucket.id,
  tone: tones[bucket.health ?? "unknown"] ?? "none",
  tip: (
    <>
      <strong>
        {bucket.health ? healthNames[bucket.health as Health] : "No data"}
      </strong>
      <span>{stamp(bucket.at)}</span>
      {bucket.latencyMs === null ? null : <span>{bucket.latencyMs} ms</span>}
    </>
  ),
});

export function HistoryStrip({
  service,
  count,
  hours,
}: {
  service: Service;
  count: number;
  hours: number;
}) {
  return (
    <Strip
      marks={history(service, count, hours).map(markOf)}
      summary={`${service.name} history`}
    />
  );
}
