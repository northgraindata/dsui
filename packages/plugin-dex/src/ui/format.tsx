import type { RunStatus, RunSummary } from "../contract";
import { ui } from "./host-ui";
// biome-ignore lint/correctness/noUnusedImports: the classic JSX runtime reads React from scope
import { React } from "./react";

const STATUS_LABELS: Record<RunStatus, string> = {
  queued: "Queued",
  running: "Running",
  valid: "Valid",
  partial: "Partial check",
  issues: "Issues",
  incomplete: "Incomplete",
};

/** The host's tones: healthy, warning, unavailable, running or muted. */
const TONES: Record<RunStatus | "none", string> = {
  queued: "running",
  running: "running",
  valid: "healthy",
  partial: "muted",
  issues: "unavailable",
  incomplete: "warning",
  none: "muted",
};

export const toneOf = (status: RunStatus | undefined) =>
  TONES[status ?? "none"];

export const isActive = (run: RunSummary | null | undefined) =>
  run?.status === "queued" || run?.status === "running";

export function statusLabel(run: RunSummary | null) {
  if (!run) return "Never checked";
  return run.status === "issues"
    ? `Issues · ${run.problemCount}`
    : STATUS_LABELS[run.status];
}

export function State({ run }: { run: RunSummary | null }) {
  return (
    <span className="dx-state" data-tone={toneOf(run?.status)}>
      {statusLabel(run)}
    </span>
  );
}

export function when(value: string | null, timeZone?: string) {
  return value
    ? new Date(value).toLocaleString(
        undefined,
        timeZone ? { timeZone, timeZoneName: "short" } : undefined,
      )
    : "—";
}

export function duration(run: RunSummary) {
  if (!run.startedAt || !run.finishedAt) return "—";
  const seconds = Math.max(
    0,
    Math.round((Date.parse(run.finishedAt) - Date.parse(run.startedAt)) / 1000),
  );
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

const STEP_TONES = {
  pending: "muted",
  running: "running",
  ok: "healthy",
  skipped: "muted",
  "needs-confirmation": "warning",
  failed: "unavailable",
} as const;

export function Steps({
  steps,
}: {
  steps: readonly {
    id: string;
    label: string;
    state: keyof typeof STEP_TONES;
    message: string;
  }[];
}) {
  const { RecordRows } = ui;
  return (
    <RecordRows
      items={steps}
      keyOf={(step) => step.id}
      minWidth={520}
      columns={[
        {
          id: "step",
          header: "Step",
          width: "minmax(140px, 0.8fr)",
          cell: (step) => step.label,
        },
        {
          id: "state",
          header: "State",
          width: "150px",
          cell: (step) => (
            <span className="dx-state" data-tone={STEP_TONES[step.state]}>
              {step.state.replace("-", " ")}
            </span>
          ),
        },
        {
          id: "detail",
          header: "Detail",
          width: "minmax(180px, 1.4fr)",
          cell: (step) => (
            <span className="dx-muted">{step.message || "—"}</span>
          ),
        },
      ]}
    />
  );
}
