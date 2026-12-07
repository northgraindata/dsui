import type { ScanSummary } from "../contract";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";

/** The host's tones: healthy, warning, unavailable, running or muted. */
export function scoreTone(score: number | null | undefined): string {
  if (score === null || score === undefined) return "muted";
  if (score >= 75) return "healthy";
  if (score >= 50) return "warning";
  return "unavailable";
}

export const isActive = (scan: ScanSummary | null | undefined) =>
  scan?.status === "queued" || scan?.status === "running";

export function when(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

export function ago(value: string | null) {
  if (!value) return "Never scanned";
  const seconds = Math.max(
    0,
    Math.round((Date.now() - Date.parse(value)) / 1000),
  );
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} h ago`;
  return `${Math.round(hours / 24)} days ago`;
}

export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** What a scan found, in a few words. */
export function findingsText(scan: ScanSummary | null | undefined) {
  if (scan?.status !== "done") return "—";
  if (scan.errors + scan.warnings === 0) return "Nothing found";
  return [
    scan.errors ? plural(scan.errors, "error") : "",
    scan.warnings ? plural(scan.warnings, "warning") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** The score as a number with its label, or what the scan is doing. */
export function ScoreBadge({ scan }: { scan: ScanSummary | null | undefined }) {
  if (!scan) return <span className="dd-muted">Never scanned</span>;
  if (isActive(scan))
    return (
      <span className="dd-state" data-tone="running">
        Scanning…
      </span>
    );
  if (scan.status === "failed")
    return (
      <span className="dd-state" data-tone="unavailable">
        Scan failed
      </span>
    );
  return (
    <span className="dd-state" data-tone={scoreTone(scan.score)}>
      <strong>{scan.score ?? "—"}</strong> {scan.label ?? ""}
    </span>
  );
}

/** A small line of the last scores. */
export function Spark({ values }: { values: readonly number[] }) {
  if (values.length < 2) return <span className="dd-muted">—</span>;
  const width = 84;
  const height = 24;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * (width - 4) + 2;
    const y =
      height - 3 - (Math.max(0, Math.min(100, value)) / 100) * (height - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const last = values[values.length - 1];
  return (
    <svg
      className="dd-spark"
      data-tone={scoreTone(last)}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`Score over the last ${values.length} scans`}
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

const RING = 52;
const CIRCUMFERENCE = 2 * Math.PI * RING;

/** The score as a ring that fills in the colour of its label. */
export function ScoreRing({ scan }: { scan: ScanSummary }) {
  const score = scan.score ?? 0;
  return (
    <div className="dd-ring" data-tone={scoreTone(scan.score)}>
      <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
        <circle
          className="dd-ring-track"
          cx="60"
          cy="60"
          r={RING}
          fill="none"
          strokeWidth="9"
        />
        <circle
          className="dd-ring-value"
          cx="60"
          cy="60"
          r={RING}
          fill="none"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          transform="rotate(-90 60 60)"
        />
      </svg>
      <div className="dd-ring-copy">
        <strong>{scan.score ?? "—"}</strong>
        <span>{scan.label ?? ""}</span>
      </div>
    </div>
  );
}

/** Where a project comes from: the dbt connection's icon, or a folder. */
export function Source({
  name,
  icon,
  folder,
}: {
  name: string | null;
  icon: string | null;
  folder: string;
}) {
  if (!name) return <>{folder}</>;
  return (
    <span className="dd-source-mark">
      {icon && <img src={icon} alt="" width={14} height={14} />}
      Connected from {name}
    </span>
  );
}
