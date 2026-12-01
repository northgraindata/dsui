import { useState } from "react";
import { useDisplayPreferences } from "./preferences";
import { clockDuration, shortStamp } from "./record-format";

export interface HistoryRun {
  label: string;
  tone: string;
  startedAt: string;
  durationMs: number | null;
}

const isRun = (value: unknown): value is HistoryRun =>
  typeof value === "object" && value !== null && "tone" in value;

/** Recent runs or results, oldest first; each mark answers on hover. */
export function History({ value }: { value: unknown }) {
  const settings = useDisplayPreferences();
  const runs = Array.isArray(value) ? value.filter(isRun) : [];
  const [shown, setShown] = useState<{ at: number; x: number; y: number }>();
  const stamp = (run: HistoryRun) =>
    shortStamp(run.startedAt, settings, new Date(), true);
  const latest = runs.at(-1);
  const failed = runs.filter((run) => run.tone === "unavailable").length;
  const pointed = shown ? runs[shown.at] : undefined;
  return (
    // One element, not a button for each run: a long list stays usable by keyboard.
    // biome-ignore lint/a11y/noStaticElementInteractions: hover only; the label says the rest
    <span
      className="dsui-run-history"
      role="img"
      aria-label={
        latest
          ? `Last ${runs.length} runs: ${failed} failed. Latest ${latest.label.toLowerCase()}, ${stamp(latest)}, ${clockDuration(latest.durationMs)}`
          : "No runs"
      }
      onMouseLeave={() => setShown(undefined)}
    >
      {runs.length ? null : <small>No runs</small>}
      {runs.map((run, at) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: hover only
        <i
          // biome-ignore lint/suspicious/noArrayIndexKey: runs only shift along
          key={`${run.startedAt}:${at}`}
          data-tone={run.tone}
          onMouseEnter={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            setShown({ at, x: box.left + box.width / 2, y: box.top });
          }}
        />
      ))}
      {shown && pointed ? (
        <span
          className="dsui-run-tip"
          style={{ left: shown.x, top: shown.y }}
          aria-hidden="true"
        >
          <strong data-tone={pointed.tone}>{pointed.label}</strong>
          <span>Started {stamp(pointed)}</span>
          <span>Duration {clockDuration(pointed.durationMs)}</span>
        </span>
      ) : null}
    </span>
  );
}
